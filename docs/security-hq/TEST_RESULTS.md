# Security HQ test results

`node --test test-security-office.js`: 25 passed.

Covered behavior includes roster uniqueness, URL and private-address rejection, redirect host isolation, DNS/IP pinning, source collection bounds, symlink and binary exclusion, line-accurate findings, secret redaction, partial coverage, AI concurrency, AI candidate rejection, cancellation, local history, restart interruption and local API Host/Origin enforcement.

`npm run build`: passed. `node test-theme-contrast.js --assert`: passed. Existing health-score tests: passed. Existing architecture-risk test invocation with `--assert`: passed.

The Security Office PDF generator was bundled and exercised against a stored website mission. It
produced a 13+ page A4 report; the executed-check ledger contained deterministic check IDs and
the capability matrix kept active tools marked worker-gated/not-run. The browser smoke check
verified the saved repository graph in both 3D and 2D modes, the Security Office route, the
Evidence tab, and the PDF download control.

The live browser smoke test against `https://github.com/usestrix/strix` used passive source review only. It inspected 517 files and reported four medium DOM-rendering leads with file/line evidence. Those leads remain `needs-review`; no exploit was run.
