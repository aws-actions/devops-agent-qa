// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import * as core from '@actions/core';

// The AWS DevOps Agent Release Testing capability is deprecated, so this action
// no longer sends the webhook. Sending it would make the Agent Space create a
// Check Run that never completes, because new Release Testing tasks are rejected.
const DEPRECATION_MESSAGE =
  'aws-actions/devops-agent-qa is deprecated: AWS DevOps Agent Release Testing was deprecated on ' +
  '2026-12-02 and this action no longer triggers test executions. Remove this step from your workflow.';

function run(): void {
  core.warning(DEPRECATION_MESSAGE);
}

run();
