# AWS DevOps Agent Release Testing Action

A GitHub Action that triggers the [AWS DevOps](https://aws.amazon.com/devops-agent/) Release Testing Agent after deployment. It automatically runs UI or API tests against your application and reports results as a GitHub Check Run on your commit.

## Prerequisites

- An AWS account with an [Agent Space](https://docs.aws.amazon.com/devops-agent/) set up
- A GitHub repository (private)

## Setup

### Step 1: Enable Release Testing in Your Agent Space

1. Navigate to the [AWS DevOps Agent Console](https://us-east-1.console.aws.amazon.com/aidevops/home?region=us-east-1#/agent-spaces)
2. Select your Agent Space
3. Go to **Capability Providers** and add GitHub (install the GitHub App to your organization)

### Step 2: Add Your GitHub Repository as a Pipeline Source

1. In your Agent Space, go to **Pipeline Sources**
2. Click **Add source** → select **GitHub**
3. Select your repository and confirm the association

### Step 3: Create a Test Profile

1. In the Agent Space Operator App, navigate to **Test Profiles**
2. Click **Add test profile**
3. Configure your test profile (target URL, test type, personas, etc.)
4. Save and note down the **Test Profile ID** (starts with `ki-`)

### Step 4: Create a Webhook Endpoint

1. In the Agent Space, go to **Settings → Webhooks**
2. Create a new webhook endpoint
3. Note down:
   - **Webhook URL**
   - **Webhook Secret**

### Step 5: Configure GitHub Repository Secrets

In your GitHub repository, go to **Settings → Secrets and variables → Actions → Repository secrets** and add:

| Secret | Description |
|--------|-------------|
| `DEVOPS_AGENT_WEBHOOK_URL` | The webhook URL from Step 4 |
| `DEVOPS_AGENT_WEBHOOK_SECRET` | The webhook signing secret from Step 4 |

### Step 6: Add the Action to Your Workflow

Add the release testing step to your workflow (e.g., `.github/workflows/release-tests.yml`):

```yaml
name: Release Tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  checks: write
  contents: read
  pull-requests: read

jobs:
  # Add any job before (e.g. build, deploy) ...

  test:
    runs-on: ubuntu-latest
    steps:

      - name: Trigger Release Tests
        uses: aws-actions/devops-agent-qa@v1
        with:
          webhook-url: ${{ secrets.DEVOPS_AGENT_WEBHOOK_URL }}
          webhook-secret: ${{ secrets.DEVOPS_AGENT_WEBHOOK_SECRET }}
          test-profile-id: <YOUR_TEST_PROFILE_ID>
          test-requirement: <WHAT_TO_TEST>  # optional
        env:
          GITHUB_TOKEN: ${{ github.token }}

  # ... or any job after
```

Replace `<YOUR_TEST_PROFILE_ID>` with the Test Profile ID from Step 3. The `test-requirement` input is optional — use it to focus the agent on specific areas (e.g., after a targeted code change).

## Inputs

| Input | Required | Description |
|-------|----------|-------------|
| `webhook-url` | Yes | The webhook URL from your Agent Space |
| `webhook-secret` | Yes | The webhook signing secret for HMAC-SHA256 authentication |
| `test-profile-id` | Yes | The test profile ID to trigger (starts with `ki-`) |
| `test-requirement` | No | Optional focus area for testing (e.g., "verify login flow after auth refactor") |

## Permissions

The workflow must declare these permissions:

| Permission | Reason |
|------------|--------|
| `checks: write` | Create and update GitHub Check Runs on the commit |
| `contents: read` | Required for `actions/checkout` in private repos |
| `pull-requests: read` | Resolve PR number from merge commit SHA |

## How It Works

1. Your workflow triggers (e.g., after deployment)
2. The action **signs and sends a webhook** to your Agent Space
3. The Agent Space **creates a Check Run** (`in_progress`) on the commit, which appears as a pending check on your PR or commit
4. The Release Testing Agent picks up the task and runs tests against your application
5. Results are reported back as a **GitHub Check Run** (pass/fail with a detailed summary)

You can view the full execution details (timeline, test cases, screenshots for UI tests) in the **Operator App** linked from your Agent Space.

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This project is licensed under the Apache-2.0 License.

