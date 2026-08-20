// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import * as core from '@actions/core';
import * as github from '@actions/github';
import * as crypto from 'crypto';
import * as https from 'https';
import * as fs from 'fs';
import { URL } from 'url';

const AGENT_TYPE_UI = 'ui';
const AGENT_TYPE_API = 'api';
const VALID_AGENT_TYPES = [AGENT_TYPE_UI, AGENT_TYPE_API];

const AGENT_TYPE_TO_PROFILE_VALUE: Record<string, string> = {
  [AGENT_TYPE_UI]: 'qaUiTesting',
  [AGENT_TYPE_API]: 'qaApiTesting',
};

async function run(): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    core.setFailed('GITHUB_TOKEN environment variable is required. Add `env: GITHUB_TOKEN: ${{ github.token }}` to your step.');
    return;
  }

  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;
  const sha = github.context.payload.pull_request?.head.sha ?? github.context.sha;

  try {
    const webhookUrl = core.getInput('webhook-url', { required: true });
    const webhookSecret = core.getInput('webhook-secret', { required: true });
    core.setSecret(webhookSecret);

    const testProfileId = core.getInput('test-profile-id') || null;
    const targetUrl = core.getInput('target-url') || null;
    const agentType = core.getInput('agent-type') || null;
    const apiSpecFile = core.getInput('api-spec-file') || null;
    const testRequirement = core.getInput('test-requirement') || null;

    // Validate: must provide either test-profile-id OR (target-url + agent-type)
    const hasProfile = !!testProfileId;
    const hasInline = !!targetUrl || !!agentType;
    let apiSpec: string | null = null;

    if (hasProfile && hasInline) {
      core.setFailed('Provide either "test-profile-id" OR "target-url" + "agent-type", not both.');
      return;
    }

    if (!hasProfile && !hasInline) {
      core.setFailed('Must provide either "test-profile-id" OR "target-url" + "agent-type".');
      return;
    }

    if (hasInline) {
      if (!targetUrl) {
        core.setFailed('"target-url" is required when using profileless execution.');
        return;
      }
      if (!agentType) {
        core.setFailed('"agent-type" is required when using profileless execution.');
        return;
      }
      if (!VALID_AGENT_TYPES.includes(agentType)) {
        core.setFailed(`"agent-type" must be one of: ${VALID_AGENT_TYPES.join(', ')}. Got: "${agentType}".`);
        return;
      }
      if (apiSpecFile) {
        if (!fs.existsSync(apiSpecFile)) {
          core.setFailed(`"api-spec-file" not found: ${apiSpecFile}`);
          return;
        }
        apiSpec = fs.readFileSync(apiSpecFile, 'utf-8');
      }
    }

    // Resolve PR number from merge commit
    let prNumber: number | undefined;
    try {
      const { data: pulls } = await octokit.rest.repos.listPullRequestsAssociatedWithCommit({
        owner,
        repo,
        commit_sha: sha,
      });
      if (pulls.length > 0) {
        prNumber = pulls[0].number;
        core.info(`Resolved PR #${prNumber} from commit ${sha}`);
      } else {
        core.info('No PR associated with this commit (direct push)');
      }
    } catch (err) {
      core.warning(`Failed to resolve PR number: ${err}`);
    }

    // Build and sign webhook payload
    const timestamp = new Date().toISOString().replace(/\.\d+Z$/, '.000Z');
    let payload: string;

    if (hasProfile) {
      payload = JSON.stringify({
        eventType: 'deployment_completed',
        testProfileId,
        testRequirement,
        repository: `${owner}/${repo}`,
        headSha: sha,
        prNumber: prNumber ?? null,
      });
    } else {
      // Profileless: send testProfileValues inline
      const testProfileValues: Record<string, string> = {
        testAgentType: AGENT_TYPE_TO_PROFILE_VALUE[agentType!],
        targetUrl: targetUrl!,
      };
      if (apiSpec) {
        testProfileValues.apiSpec = apiSpec;
      }

      payload = JSON.stringify({
        eventType: 'deployment_completed',
        testProfileValues,
        testRequirement,
        repository: `${owner}/${repo}`,
        headSha: sha,
        prNumber: prNumber ?? null,
      });
    }

    const signature = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${timestamp}:${payload}`)
      .digest('base64');

    // POST to webhook (retry once on 403 for rate limiting)
    let response = await post(webhookUrl, payload, timestamp, signature);
    if (response.statusCode === 403) {
      core.warning(`Webhook returned 403, retrying in 2s...`);
      await new Promise(r => setTimeout(r, 2000));
      response = await post(webhookUrl, payload, timestamp, signature);
    }
    core.info(`Webhook response: ${response.statusCode}`);

    if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`Webhook returned HTTP ${response.statusCode}: ${response.body}`);
    }

    core.info('Successfully triggered QA Agent execution');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'An unexpected error occurred';
    core.setFailed(message);
  }
}

interface HttpResponse {
  statusCode?: number;
  body: string;
}

function post(url: string, body: string, timestamp: string, signature: string): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return reject(new Error('webhook-url must use HTTPS protocol'));
    }
    const options = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'x-amzn-event-timestamp': timestamp,
        'x-amzn-event-signature': signature,
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
    });

    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('Webhook request timed out after 30 seconds'));
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

run();
