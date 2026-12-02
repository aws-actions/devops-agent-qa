# AWS DevOps Agent Release Testing Action (deprecated)

> [!WARNING]
> **This action is deprecated.** AWS DevOps Agent Release Testing was deprecated on 2026-12-02, and this action no longer triggers test executions. When it runs, it logs a deprecation warning and exits without contacting your Agent Space.

## What to do

Remove the `aws-actions/devops-agent-qa` step from your workflows, for example:

```yaml
      - name: Trigger Release Tests
        uses: aws-actions/devops-agent-qa@v1
        with:
          webhook-url: ${{ secrets.DEVOPS_AGENT_WEBHOOK_URL }}
          webhook-secret: ${{ secrets.DEVOPS_AGENT_WEBHOOK_SECRET }}
          ...
```

You can then delete the `DEVOPS_AGENT_WEBHOOK_URL` and `DEVOPS_AGENT_WEBHOOK_SECRET` repository secrets if nothing else uses them.

If you made the Release Testing check a required status check in a branch protection rule or ruleset, remove it from that rule too, or pull requests waiting on it won't be mergeable.

The previous documentation is available in this repository's history.

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This project is licensed under the Apache-2.0 License.
