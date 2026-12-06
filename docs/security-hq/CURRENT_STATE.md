# Security HQ current state

The existing Aliya AI application is a React/Vite single-page client with an Express backend. Repository analysis, architecture intelligence, graph views, RAG chat and PDF reporting predate Security HQ and remain available. Security HQ is an additive feature at `#security-office` and `/api/security`.

## Capability matrix

| Capability | Status | Evidence / location |
| --- | --- | --- |
| Repository-only passive review | Verified | `server/security-office.js`, `security-sources.js`, browser run against `usestrix/strix` |
| Website-only passive response review | Verified | URL, DNS, IP pinning, redirect and response checks in `security-sources.js` |
| Same-host JavaScript asset review | Verified | Bounded linked-script collection and redacted Telegram credential-pattern checks |
| Combined repository + website scope | Verified | Mission scope stores both targets and coverage separately |
| Exactly 12 persistent identities | Verified | `server/security-agents.json`, `server/security-agent-registry.json` |
| Permission-aware skill registry | Verified | `server/security-skill-registry.json`, `/api/security/skills` |
| Security tool adapter registry | Registered, worker-gated | `server/security-tool-registry.json`, `/api/security/tools`; availability is reported without host execution |
| Rootless worker scaffold | Clone-runnable, tools disabled by default | `worker/`, `docker-compose.security-worker.yml`; read-only mount, no network, limits and emergency stop |
| Claude BugHunter capability map | Passive capabilities enabled, active capabilities gated | `server/bughunter-capabilities.json`, `/api/security/bughunter-capabilities` |
| Bounded parallel specialist work | Verified | Nine specialists run concurrently; reviewer, report and lead stages follow |
| Evidence status and redaction | Verified | `security-checks.js`; all findings remain `needs-review` or `observed` |
| AI provider review | Implemented, provider-dependent | `security-ai.js`; deterministic tests use a stub; live API requires user key |
| Mission history and restart recovery | Verified | local JSON snapshots under `.aliya-ai/security-office/` |
| Real-time event protocol | Implemented as replayable event log | Sequence, timestamp, agent and kind in `scan.events`; polling restores state |
| Active testing / exploit validation | Unsupported by design | No target code execution or active exploitation is enabled |
| Container sandbox / browser lab | Unsupported | Requires a separately provisioned worker service |
| OSV/CVE, Semgrep, Gitleaks, ZAP, Trivy, Playwright | Registered, unavailable until worker | Tool metadata and safe command plans exist; no external binary is silently executed |
| Security HQ PDF export | Verified | 13+ page client-side report includes the executed check/script ledger, findings, timeline, capability matrix and safety provenance |
| SARIF export | Not implemented | Tool adapters are registered, but SARIF ingestion/export is a future increment |
