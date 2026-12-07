# Aliya AI

**Google Maps for codebases** — point it at any public GitHub repository and get a 3D graph
you can read, an AI that answers from the real code, and a blast radius for every file.

Aliya AI is a local-first developer tool. It clones the repository to your machine, parses it
locally, and never sends your source anywhere. The only network call it makes is the one you
configure yourself, with your own model key.

---

## Quick start

Pick whichever fits — all three end up on the same local app.

### One command, nothing to install

```bash
npx aliya-ai@latest serve
```

### Install it globally

```bash
npm install -g aliya-ai
aliya-ai serve
```

### From source

```bash
git clone https://github.com/Gokul369Raj/aliya-ai-2.git
cd aliya-ai-2
npm install     # installs the server, then installs and builds the web UI
npm start       # opens the app
```

`npm install` runs a `prepare` step that installs the client and builds it, so there is no
second `cd client && npm install` dance. If a build is already present (the npm package ships
one), that step is skipped.

**Requirements:** Node **20+** and **git** on your `PATH`.

### Windows

The commands above are identical in **PowerShell**, **Command Prompt** and **Git Bash** — there
are no Unix-only flags anywhere. Install two things first:

1. **Node 20+** — [nodejs.org](https://nodejs.org) (the `.msi` installer). Check with `node -v`.
2. **Git for Windows** — [git-scm.com/download/win](https://git-scm.com/download/win). Keep the
   default *"Git from the command line and also from 3rd-party software"* option, otherwise
   `git` is not on `PATH` and the clone step fails.

```powershell
git clone https://github.com/Gokul369Raj/aliya-ai-2.git
cd aliya-ai-2
npm install
npm start
```

`npm start` opens the app at <http://127.0.0.1:3001>. If Windows Firewall asks, allow Node on
**private networks** only — the server binds to localhost and is not exposed.

What is handled for Windows specifically:

- npm is invoked through a shell (`npm.cmd` cannot be spawned directly on Node 20.12+).
- The port-in-use check uses `netstat` on Windows and `lsof` on macOS/Linux.
- `.gitattributes` forces LF for source files, so a Windows checkout behaves like a macOS one.
- A failed UI build during `npm install` does not abort the install — `npm start` retries it.

---

## CLI

```
aliya-ai serve                 start the local app and open it in the browser
aliya-ai analyze <repoUrl>     index a public GitHub repository from the terminal
aliya-ai list                  list indexed repositories
aliya-ai status [repoId]       show index status (defaults to the newest)
aliya-ai clean [repoId]        delete a repository's clone and analysis
aliya-ai impact <path> [repo]  what breaks if this file changes
aliya-ai trace <a> <b> [repo]  shortest import chain between two files
aliya-ai prepare               install and build the web UI only
```

`serve` accepts `--port 3001` and `--no-open`. `impact` accepts `--depth <n>` (default 4).

```bash
$ aliya-ai impact src/domain/result.ts

  src/domain/result.ts
  risk high

  Upstream — 599 file(s) depend on this
    depth 1  261 file(s)
      src/adb/AdbCommand.ts
      src/adb/AdbProvider.ts
      …

  Limits of this answer
    · Computed from static import edges. Dynamic imports and string-built
      module paths are not represented.
    · Folder containment edges are excluded on purpose.
```

---

## What it does

### 2D and 3D graphs you can actually read

The layout is deterministic, so the map is the same shape every time you open it. The 3D view
seeds nodes on a Fibonacci sphere with hubs pulled toward the core — once the force layout
settles, connected files cluster into lobes and the whole thing reads like the repository's
brain rather than a flat disc.

Encoding is stated, not guessed:

| Channel | Meaning |
|---|---|
| **Colour** | Language (or category, when the filter type is switched) |
| **Shape** | `folder` → rounded square · `file` → circle · `important` → diamond |
| **Edge** | solid + arrowhead = **imports** · faint dashed = **contains** · dotted = semantic |

**Focus mode.** Click any node and everything outside it and its direct neighbours fades to a
ghost and loses its label. "Show me only this and what it touches" is the point of clicking.

### AI that answers from the code, and says what it couldn't check

Bring your own OpenAI, Anthropic, Gemini, DeepSeek, OpenRouter or OpenAI-compatible key. It is
sent per request and never stored on the server.

Answers stream in as they are generated, and every answer ends with two lines:

- **Verified from** — the exact files and symbols the answer rests on
- **Not verified** — what was not or could not be checked

The prompt is assembled from the scanned graph, the file inventory and verbatim code excerpts,
budgeted per question type (~15k characters for a 2,200-file repository). If the evidence is
not there, the assistant says `Not Detected` / `Unable to Verify` rather than guessing.

### Impact and trace

`impact` walks the dependency graph upstream and downstream, grouped by depth, and reports the
risk shape. `trace` finds the shortest import chain between two files and states the direction
of every hop. Both are pure graph computations over edges the scanner already found — no
re-parsing, and every result carries the list of things it does not cover.

### Health score that accounts for itself

Architecture, code quality, security, maintainability and documentation are each scored by a
**ledger**: every signal records the exact delta it applied. The panel shows the weighted-mean
arithmetic, per-category earned/lost chips, and for the open category a line like:

```
starts at 50 · +26 earned · −97 lost · = 0 · ran past the scale, capped at 0
```

Nothing is inferred on the client — if a signal cost 8 points, the server said so.

### Architecture and flows

Detected layers and execution flows, rendered as a layered walkthrough. A flow only appears
when the repository actually has that capability: authentication, payments, caching, queues and
websockets show up only if a dependency, a code signature or a naming convention proves them,
and each flow reports how it was proven plus the files it covers.

The Architecture Flow Explorer uses compact, source-backed boxes with labeled verified edges.
Use **All layers**, **Frontend**, or **Backend** to focus the map without changing the underlying
evidence. The Evidence Ledger keeps source coverage, confidence/provenance, verified edge types,
methods, and explicit limitations visible beside the diagram.

### Commit graph

A branch-lane view with author colours, merges, filters (author, message, file, date range) and
a commit inspector. Deeper history is fetched on demand the first time.

### PDF report

A full repository intelligence report, generated client-side and readable in the built-in
viewer or downloadable.

### File inspector

Click any node to open it in a built-in Monaco editor.

---

## How it works

```
GitHub URL
   │  git clone --depth 1
   ▼
local clone ──► scan (files, languages, imports)
   │
   ├─► graph (nodes + edges)  ──► 2D / 3D view, impact, trace
   ├─► search index (RAG)     ──► AI context
   ├─► architecture flows     ──► layered walkthrough
   └─► health + git signals   ──► scored panels
```

Commit history is **not** stored in the analysis payload — it is deepened lazily
(`git fetch --deepen --filter=blob:none`) the first time you open the commit graph, so the
initial scan stays fast.

---

## Data and privacy

- Everything lives in `.aliya-ai/` next to the checkout (gitignored). Repositories are cloned
  there and analyses are stored in `projects.json`.
- Set `ALIYA_STORAGE_ROOT=/some/path` to keep that workspace somewhere else — a mounted volume,
  for instance.
- **Your API key is never written to disk by the server.** It travels with the request and is
  used for that call only. The browser can remember the configured key in local storage.
- Repository chat builds its index locally. The selected model provider receives your question,
  relevant history, repository metadata, and up to five short source excerpts with file and
  line citations. Credential redaction is best effort. Set `ALIYA_AI_SOURCE_EXCERPTS=0` before starting
  the server to suppress the source excerpts in repository chat. Metadata and history still go
  to the selected provider. Use a local provider if the prompt must stay on your machine.
- Architecture Flow Explorer includes a static reverse-engineering ledger. It uses bounded Babel
  AST evidence for JavaScript/TypeScript symbols, imports, calls, dynamic imports, re-exports,
  and route declarations, then combines it with the import, capability, and risk graphs. The
  explorer shows the methods used, verified edge types, source coverage, and explicit unknowns;
  static relationships are never presented as proof of runtime execution. This is the
  repository-safe evidence workflow adapted from [Archify](https://github.com/tt-a1i/archify)
  and [REA](https://github.com/morluto/rea).
- See [the architecture audit and retrieval benchmark](docs/AI_ARCHITECTURE_AUDIT.md) for the
  model, storage, and retrieval trade-offs.
- Only **public GitHub repositories** are supported. Private repositories would need GitHub
  OAuth, which is not implemented.
- The app is local-first by design: it is a Node server that clones to disk, so it does not run
  on serverless platforms (Vercel/Netlify functions have no persistent filesystem and a short
  timeout). Run it on a machine with a disk.

---

## Development

```bash
npm run dev      # server + client with hot reload (stable 4173 port)
npm run lint     # lint the client (must stay clean)
npm run build    # production build into client/dist
npm start        # serve the built client
```

### Tests

Ad-hoc checks live at the repo root and run directly with Node:

```bash
node test-theme-contrast.js --assert               # every colour clears its WCAG floor
node --test test-security-office.js                 # Security Office safety and orchestration suite
node test-health-score.js                          # scores are backed by real scanner fields
node test-chat-markdown.js                         # chat markdown renderer
node test-store-merge.js                           # projects.json survives concurrent processes
node test-prompt-quality.js [repoId] ["question"]  # the AI prompt is well-formed
node test-pdf-report.mjs --write=out.pdf           # generate a report and inspect it
node test-architecture-flows.js --assert           # flows are real, never invented
node test-architecture-flows.js <repoPath> [name]  # report every flow for a clone
```

`test-theme-contrast.js` is the design gate: it reads the CSS and the palette module and fails
if any text or graphic colour drops below its floor, if a dimmed state is darker than an active
one, or if the brand neon green is used as a category fill.

The development launcher keeps the orchestrator alive and runs Vite with `--strictPort`, so a
busy port fails clearly instead of silently moving the browser to 4174/4175. The landing-page
module safety window is 20 seconds to accommodate cold clones and Monaco startup without a
false “app did not load” screen.

---

## Design

One theme, everywhere: neo-brutalism. 2px ink borders, hard offset shadows, zero radius, pure
white cards on warm paper, butter-yellow hover. The PDF report carries its own copy of the same
rules because it writes raw PDF operators.

See [`DESIGN.md`](DESIGN.md) for the full map, the palette contract and the graph legibility
rules.

---

## License

MIT

## Security Office

Open **Security Office** from the landing page or repository toolbar, or visit
`http://127.0.0.1:4173/#security-office` during development. The production app
serves the same feature at `http://localhost:3001/#security-office`.

The office has **12 characters**: Atlas (lead), Scout (surface mapping), Cipher
(authentication), Nova (injection), Pixel (frontend), Vault (secrets), Patch
(dependencies), Relay (API boundaries), Harbor (configuration), Pulse
(reliability), Lens (evidence review), and Memo (reporting). Every character has a
separate role, personality, palette and pixel avatar. The office uses the existing
cream/green palette, hard ink borders and square corners described in DESIGN.md.

### Architecture analysis and implementation plan

The existing application is a React/Vite single-page UI backed by Express. Its
repository graph, architecture analysis, search index and AI chat already have
separate responsibilities. The office keeps its scans separate from graph jobs:
opening an assessment does not replace a repository analysis or modify its files.

The implemented flow is:

1. Accept a public GitHub repository and/or public website, with target permission
   acknowledgement. Atlas dispatches a recorded mission brief.
2. Collect a fresh shallow Git snapshot and/or a bounded public HTTP response.
   Record the commit, inspected file count, skipped files and response metadata.
3. Dispatch nine specialists concurrently. Run concrete source patterns and
   passive response checks. Optional AI review examines relevant, redacted source
   excerpts and can propose additional source-grounded leads.
4. Lens deduplicates and checks evidence availability. AI candidates with invented
   files, incorrect line numbers or mismatched evidence are discarded.
5. Memo prepares the report; Atlas assembles the debrief. The office replays real
   briefing/report events, including the boss arriving and specialists carrying
   reports to the boss. Animation playback is separate from actual execution state.
6. Save the assessment locally, support cancellation and restart recovery, and
   expose searchable/filterable evidence, individual agent reports, mission
   history, JSON export and Markdown export. Keyboard selection, motion pause and
   reduced-motion preferences are supported.

### What the checks mean

Without an API key, the office runs **deterministic source checks and passive web
checks**. These include selected JS/TS authentication and crypto patterns, command
and SQL sinks, DOM HTML sinks, token storage, credential markers, CORS, redirects,
request-controlled fetches, TLS/debug settings, empty catches, blocking process
calls, npm manifest hygiene, security headers and HTTP error responses.

With **Enable AI team review**, the nine specialists each make an independent
provider request; Lens, Memo and Atlas follow with their own requests. There are
up to 12 calls per mission. Supported adapters: OpenAI, Anthropic, Gemini,
OpenRouter, FreeModel, xAI, DeepSeek, Mistral, Groq, Perplexity, Together AI, Fireworks AI,
Cerebras, DeepInfra and Hugging Face, plus local Ollama and LM Studio. All of these use the
same OpenAI-compatible adapter, so model lists are loaded from each provider's `/models`
endpoint when available. OpenRouter is the broadest
option when you need a model that is not in the short picker: enter its
`author/model` ID as a custom model. FreeModel can load the key-scoped model list
from its `/v1/models` endpoint after the key is entered. Direct-provider catalogs are intentionally
short and can change; the custom model field prevents a stale catalog entry from
blocking a valid provider model. Source excerpts and evidence are sent to the
selected provider. API keys from the Security Office panel are held in memory
and are never included in scan reports. The application's existing saved chat
configuration may prefill the panel.

For the main repository chat, choose **Ollama (local)** or **LM Studio (local)** and enter
the model loaded by that server; both can work without an API key. **Custom / local
OpenAI-compatible** remains available for another self-hosted gateway through
`ALIYA_CUSTOM_BASE_URL` (default `http://localhost:11434/v1`). Hosted providers still
require their own key. Provider failures are reported with the provider response and the
buffered request path remains available when streaming is unavailable.

A matched source line proves that the line exists, **not that an exploit exists**.
Static matches and AI suggestions remain `needs-review`; missing headers are
informational `observed` response properties. Confidence labels distinguish
`pattern`, `response` and `ai-hypothesis`. No automated result is promoted to a
confirmed exploit. Partial collection/provider failures remain visible. No matches
must never be interpreted as a clean bill of health.

Current scope is deliberately explicit: no authenticated browser sessions, runtime
execution of target code, active exploitation, private repositories, dependency
CVE/advisory database lookup or automatic patches. Python and other language files
can be included in bounded AI samples; deterministic rules primarily cover
JavaScript/TypeScript. Dependency analysis currently describes manifest/lockfile
hygiene, not a vulnerability audit. Specialist completion means its configured
checks finished, not that the whole vulnerability class was exhausted.

### Runtime boundaries

- Security API routes are local-only, with Host and Origin checks. Hosted or
  multi-user operation requires a separate authenticated service boundary.
- Website collection accepts public HTTP(S) targets on ports 80/443, without
  URL credentials, query parameters or fragments. It validates DNS, pins the
  checked IP to the request, revalidates every redirect and refuses redirects to
  other hosts (except the same host's `www` variant).
- Website bodies stop at 1 MiB, with 12-second connection/response timeouts,
  an 8-second DNS deadline and at most three redirects.
- Git clones time out after two minutes. Target code, hooks, package installs and
  build scripts are not run. Source collection excludes symlinks/generated folders
  and is bounded to 1,500 text files, 300 KB per file, 12 MiB total and 15,000
  directory entries. These are source-reading limits, not clone-size limits.
- Two missions can run at once. AI requests time out after 45 seconds. Stopping a
  mission aborts pending work and retains finished evidence.
- Reports live in `.aliya-ai/security-office/` (or under `ALIYA_STORAGE_ROOT`).
  Temporary scan checkouts are removed at the end. Interrupted saved missions are
  labelled on restart. History lists the latest 30 reports; older reports remain
  on disk. Review notes and evidence should be treated as potentially sensitive.

### Research and skill setup

The four requested repositories were inspected during development. Any local
`research-repos/` checkouts are optional research material and are not required
for a fresh clone. Their external runtimes are **not bundled or silently
executed** by Security Office.

| Reference | Inspected commit | How it informed this implementation |
| --- | --- | --- |
| [Strix](https://github.com/usestrix/strix) | `8215c77` | Specialist orchestration, evidence and the distinction between static leads and runtime validation. The actual Strix engine requires its own Docker/LLM setup. |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `d13dcbe` | Keyboard access, readable feedback, responsive layout, motion controls and consistent use of the existing design system. |
| [Claude BugHunter](https://github.com/elementalsouls/Claude-BugHunter) | `de18e36` | Evidence hygiene, validation gates, conservative severity and explicit unknowns. No attack payload library is executed. |
| [Claude Mem](https://github.com/thedotmack/claude-mem) | `b188729` | Persistent history and progressive retrieval (list summaries before opening full reports). The implementation uses local JSON storage, not the Claude Mem runtime. |

Eight compatible skills were installed in the local Codex skills directory:
`ui-ux-pro-max`, `find-security-vulnerabilities-in-code`,
`application-security-testing`, `triage-validation`, `evidence-hygiene`,
`hunt-nodejs`, `hunt-dom`, and `mem-search`. Newly installed skills are available
from the next Codex turn. `mem-search` additionally needs its own memory worker/MCP
connection before it can search Claude Mem; installing its instructions does not
install that service. Reference repository code/licenses remain in their clones;
the new app implementation and SVG artwork are original.

### Verification

Run `node --test test-security-office.js`, `npm run build`, and the existing theme,
health-score and architecture-risk tests. The dedicated suite exercises source
line accuracy, secret redaction, URL/IP/redirect isolation, symlink exclusions,
parallel AI orchestration, evidence rejection, cancellation, history, restart
recovery and partial failures. AI orchestration tests use a deterministic provider
stub; a live paid provider requires the user's API key and has not been exercised
by the automated suite.

### Optional isolated security worker

The repository includes a clone-runnable worker scaffold for tool execution. It
is separate from the Aliya web process and runs as a non-root container with a
read-only checkout, no network by default, CPU/memory/PID limits, bounded
runtime and an emergency stop endpoint. Tools remain disabled until reviewed
tool images and explicit authorization are supplied.

```bash
cp .env.security-worker.example .env.security-worker
# Edit ALIYA_WORKER_TOKEN, ALIYA_WORKER_AUTHORIZATION_ID and ALIYA_CHECKOUT_DIR
docker compose --env-file .env.security-worker -f docker-compose.security-worker.yml up --build
```

The worker listens only on `127.0.0.1:8787`. Emergency stop requires the bearer token:

```bash
curl -X POST http://127.0.0.1:8787/v1/emergency-stop \
  -H "Authorization: Bearer $ALIYA_WORKER_TOKEN"
```

No command is accepted unless its tool ID is explicitly enabled, the request
contains the matching authorization ID, and the workspace stays inside the
read-only `/workspace` mount. The default image intentionally contains no
security scanner binaries; install and pin them in a reviewed worker image
before adding IDs to `ALIYA_WORKER_ENABLED_TOOLS`.
