# Security HQ architecture

```text
SecurityOffice.jsx ── polling/replay ── /api/security ── SecurityOffice service
       │                                      │                 │
 pixel event renderer                         │                 ├─ scope + authorization policy
       │                                      │                 ├─ bounded source/HTTP collectors
 evidence explorer                            │                 ├─ deterministic specialist checks
       └─ agent inspector                      │                 ├─ optional provider adapter
                                              │                 ├─ Oracle/Memo/Atlas gates
                                              │                 └─ atomic local report snapshots
```

The backend never executes repository scripts. A fresh shallow Git checkout is read as text only, with symlinks, generated directories, binary files and oversized files excluded. Website requests validate DNS and destination addresses, pin the checked address and revalidate redirects. The local-only API also validates `Host` and `Origin`.

AI receives redacted, role-relevant excerpts and structured evidence. It cannot add a finding unless its proposed file, line and exact evidence match an excerpt already supplied by the collector. Provider keys are accepted only in the request, held in memory and never persisted.

The frontend's office animation consumes the stored mission events. It does not invent completed work or findings; decorative idle motion is paused for reduced-motion users and can be paused manually.
