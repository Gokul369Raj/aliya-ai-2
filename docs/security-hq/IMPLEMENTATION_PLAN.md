# Security HQ implementation plan

## Completed

- Audit existing Aliya AI client, server, analysis engine and theme.
- Clone and inspect requested upstream references and install compatible local skills.
- Add the 12-agent registry, canonical aliases, roles, permissions and sprite metadata.
- Add passive repository/website collectors, SSRF/redirect protections and local-only mission API.
- Add bounded parallel orchestration, cancellation, checkpointing, restart recovery and event replay.
- Add evidence lifecycle, deduplication, source-line validation and secret redaction.
- Add optional multi-provider AI review with structured candidate validation.
- Add pixel office, boss briefing, report hand-off animation, agent inspector, history, filters and exports.
- Add dedicated regression and security-boundary tests.

## Next safe increments

1. Add production-grade worker images for each tool. The clone-runnable rootless worker scaffold now exists in `worker/` and `docker-compose.security-worker.yml`; tool images still need to be supplied and pinned before enabling them.
2. Provision the worker required by the registered Semgrep, OSV-Scanner, Gitleaks and Trivy adapters; retain version, provenance and tool errors in the evidence store.
3. Add a documented active-testing mode that requires a second scope configuration, target ownership proof, request budget and emergency stop. Do not enable it by default.
4. Add a coverage-aware score model with an “insufficient evidence” state and tests; do not reuse repository health score as a security score.
5. Add SARIF export and a source viewer that opens only stored, redacted evidence.
