# Security HQ progress

Last verified: 2026-12-06.

- 25 dedicated Security HQ tests pass.
- Permission-aware skill catalog is registered; passive capabilities are enabled and active/lab capabilities remain disabled until an isolated worker is provisioned.
- Website passive review now inspects up to 12 same-host linked JavaScript assets and reports exposed Telegram token patterns with redacted evidence.
- ZAP, Semgrep, OSV-Scanner, Gitleaks, Trivy and Playwright are registered as worker-gated adapters; the local deployment intentionally performs no host-process or active-target execution.
- Clone-runnable worker scaffold added with rootless Docker Compose, read-only checkout, no network by default, CPU/memory/PID/time limits, bearer authorization and emergency stop.
- Claude BugHunter passive capabilities are mapped into the Aliya registry; active injection, authorization, upload, race and RCE capabilities remain worker-gated.
- Brute-force/rate-limit, SSRF metadata, SQLi/XSS, file upload, race-condition, auth/MFA, deserialization/RCE and HTTP-smuggling capabilities are explicitly registered as disabled laboratory/worker checks.
- Client production build passes.
- Security Office PDF export now includes a 13+ page evidence report with agent check IDs, event counts, findings, capability status and provenance; legacy scans receive a transparent deterministic-catalog fallback.
- Theme contrast checks pass.
- Browser verification passed at desktop and 375px: office, 12 selectable agents, mission launch, real Strix scan, evidence filter, history restore and responsive layout.
- Real passive Strix scan inspected 517 files and produced 4 medium `needs-review` DOM sink leads. None were confirmed vulnerabilities.
- The two Security HQ prompts were incorporated. A separate trackpad-app prompt found in the attachment cache was unrelated to this repository and was intentionally not applied.
