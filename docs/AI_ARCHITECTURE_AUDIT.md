# Aliya AI architecture audit and retrieval update

Audited the local Aliya AI checkout, with the published `ce31198` snapshot as a reference. Findings describe implementation paths and their limits. Security coverage in this audit is defensive source and configuration review.

## System inventory

| Area | Implementation evidence | Limitation |
| --- | --- | --- |
| Web app and API | Vite/React in `client/src/App.jsx`; `client/src/api.js` calls Express routes in `server/index.js`. `bin/cli.js` starts the built app and `scripts/dev.js` provides the dev runtime. | Local single-user architecture, no hosted tenant isolation. |
| Providers and keys | `server/model-catalog.js` resolves model IDs and endpoint URLs. `server/ai.js` implements sync and streamed transports. `App.jsx` persists assistant settings to browser local storage. | Browser-persisted keys are not an OS keychain. External inference sends prompt data to the selected provider. |
| Repository ingestion | `server/repo-analyzer.js` validates GitHub URLs, clones with simple-git, walks and scans bounded source, builds an analysis graph and file index. `server/index.js` exposes job progress. | Snapshot scan with file and size limits. No Git-diff incremental crawl. |
| Code representation | `extractImportBindings` and `extractRouteDefinitions` in `server/architecture-intelligence.js`; `extractFunctions` and `extractFunctionCalls` in `server/code-intelligence.js`. | Existing graph extraction relies on patterns and heuristics. It does not resolve runtime dispatch or data flow. |
| UX and 3D graph | `client/src/components/Graph3D.jsx` renders file/folder data using react-force-graph-3d. `FlowExplorerPanel.jsx` exposes architectural flows. | Edges vary in evidence strength. This is a relationship view with no runtime exploit verification. |
| Blast radius and health | `analyzeImpact` and `tracePath` in `server/impact-analysis.js` traverse source-derived edges. `analyzeHealthScore` in `server/health-score.js` aggregates evidence by category. | Reachability is through the indexed graph. Health scores are heuristic, not a security assurance rating. |
| Security Office and pets | `createOfficeService` in `server/security-office.js` drives the 12 role definitions. `server/security-sources.js` bounds website and repo collection. `scanAgent` in `server/security-checks.js` derives findings. `PixelOffice.jsx` shows mission state. | Role-based workflow around bounded deterministic checks. No demonstrated durable distributed agent runtime. |
| Scanner policy | `server/security-tooling.js`, `server/security-tool-registry.json`, `worker/server.js` and `docker-compose.security-worker.yml` define policy and isolation. | Registry and readiness entries do not prove a scanner or a check ran. No new scanner integration in this change. |
| Storage and memory | `server/store.js` stores project metadata in local JSON and holds a per-repository in-memory search index. `server/token-manager.js` budgets prompt sections and recent messages. Browser summary services provide separate client-side summaries. | Process restarts rebuild the chat index from the clone. History is user/session context with no durable agent memory. |

## Feature status

“Alternative” means the existing system uses a different mechanism. “Partial” means a usable subset exists.

| Feature | Previous status | Current status | Implementation evidence | Verification |
| --- | --- | --- | --- | --- |
| Repository RAG | Partial, file search plus file-prefix excerpts | Improved, file search plus query-specific source excerpts | `buildSearchIndex`, `buildRichContext`, `bestExcerpt` | Six known-symbol cases and prompt tests |
| Keyword and hybrid search | Implemented | Implemented | `searchIndex`: BM25, subword cosine, symbol signals and file-neighbor boost | Existing RAG assertions |
| Vector embeddings | Alternative | Alternative | `buildEmbedding` uses deterministic hashed subwords and corpus IDF | RAG unit assertions |
| Neural semantic/code search and configurable embedding providers | Missing | Missing | No learned embedding model serving or model/version metadata for vectors | Unmeasured |
| Persistent local vector DB | Missing | Missing | `store.js` holds vectors in process memory | Unmeasured |
| Evidence reranking | File-level heuristic | File ranking plus deterministic excerpt ranking | `searchIndex` then `bestExcerpt` | Controlled excerpt benchmark |
| AST code chunking | Missing for chat | Partial, JS/JSX/TS/TSX spans with line-window fallback | `sourceRanges` with Babel, top-level statements and class members | Complete late TS function test, non-JS fallback test |
| Reverse-engineering evidence ledger | Missing | Partial static graph | `server/reverse-engineering.js` parses JS/TS ASTs for symbols, imports, calls, dynamic imports, re-exports and route declarations; `reverseEngineering` exposes methods, coverage and unknowns | `test-reverse-engineering.js` plus architecture flow/risk suites |
| Incremental indexing and cache | Rebuild on restart | Partial, lazy AST ranges keyed by repo/path/content hash | `resolveSearchIndex`, `rangesCache` | Changed-content and isolation fixture |
| Per-chunk metadata | Missing as a general index | Partial | Excerpt path, line bounds, detected symbols, truncation and internal SHA-256 | Range and hash assertions. No immutable commit binding |
| Knowledge graph and GraphRAG | Partial, file dependency graph informs retrieval | Partial, reused alongside excerpt selection | `buildArchitectureIntelligence`, `buildAdjacency`, `searchIndex` | Flow and risk regressions |
| Code Property Graph, taint and resolved data flow | Missing | Missing | Regex-derived call tokens and risk rules are limited static evidence | Unmeasured |
| LangChain | Alternative | Alternative | Direct provider adapters, context and streaming in `server/ai.js` | Existing normal entry points retained |
| LangGraph | Missing | Missing | No graph runtime dependency. Existing Security Office service owns state. | No durability or resume test |
| Agentic workflow, multi-agent orchestration | Partial | Partial | Existing registry, scheduler and scan lifecycle | No new orchestration implemented |
| Tool calling and agent memory | Partial deterministic dispatch, no general LLM tool dispatcher or durable memory | Same | Security Office service and chat context manager | No new runtime capabilities claimed |
| Context management | Implemented with approximate budgets | Improved evidence budget and explicit empty evidence | `server/token-manager.js`, `buildRichContext` | Evidence and privacy tests |
| Prompt injection resistance | Partial | Improved, still partial | Untrusted-data instruction, source excerpt guards, first-party provider system policy | Payload-level prompt checks. No live provider adversarial evaluation |
| Evidence-backed security findings | Partial deterministic evidence | Same | `scanAgent` and redacted source matches | No exploit validation or security precision benchmark |
| Attack path visualization | General dependency and impact views only | Same | `Graph3D.jsx`, `tracePath` | No attack-path engine implemented |

## Research and technology decisions

The table compares architectural fit. Where a candidate was not run locally, accuracy, throughput and memory are unmeasured. Upstream licensing and optional cloud editions are separate from the version that Aliya distributes.

| Candidate and source | Fit, requirements and decision |
| --- | --- |
| [Babel parser](https://babeljs.io/docs/babel-parser/) | Selected `@babel/parser@7.29.17` (MIT, about 2 MB unpacked before dependencies). Runs locally in Node and parses JS, JSX and TS without executing repository code. Its line locations support precise excerpt selection. |
| [Tree-sitter](https://github.com/tree-sitter/tree-sitter), [TypeScript compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API) | Tree-sitter offers incremental parsing and broader language coverage with per-language grammars and binding setup. The TS compiler offers richer JS/TS analysis but full-project type analysis costs more than parsing a handful of files. Neither is required for this excerpt change. |
| [Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval), [SQLite FTS5](https://www.sqlite.org/fts5.html) | The retrieval research motivates lexical plus dense retrieval and reranking. Aliya already has a no-service lexical and hashed-vector baseline. SQLite FTS5 is an embedded persistence candidate for BM25. This benchmark measures passage selection, not fusion weights or a neural model. |
| [Transformers.js](https://github.com/huggingface/transformers.js) | Node-compatible local inference candidate, registry version observed `4.3.2`. Requires model artifacts, runtime memory and a separately reviewed model license. Compare a compact quantized model and a code-trained candidate against the hashed baseline before changing defaults. No neural model was downloaded or benchmarked. |
| [LanceDB](https://github.com/lancedb/lancedb), [Qdrant](https://github.com/qdrant/qdrant), [Chroma](https://github.com/chroma-core/chroma) | LanceDB has an embedded JS option (npm `0.42.1` observed) and a native distribution footprint. Qdrant is suited to a separately managed vector service. Chroma offers a local/server ecosystem, with the JS client typically using a server. Retain the in-memory store until measured scale justifies persistent indexing and its migration/deletion lifecycle. |
| [LangChain.js](https://github.com/langchain-ai/langchainjs), [LangGraph.js](https://github.com/langchain-ai/langgraphjs) | Provider adapters and resumable workflows are relevant. LangGraph npm `1.7.7` was observed. Direct adapters already support the existing gateway catalog. A durable workflow would need a state schema, cancellation/restart tests, and storage ownership before adopting another orchestration layer. |
| [Microsoft GraphRAG](https://github.com/microsoft/graphrag), [Joern](https://github.com/joernio/joern) | GraphRAG provides entity/community workflows with an additional indexing model and runtime. Joern provides a code property graph via a separate analysis stack. The current import graph is inexpensive and already powers 3D and blast-radius views. Treat graph edges as static observations or inferences. |
| [Semgrep](https://github.com/semgrep/semgrep), [CodeQL](https://github.com/github/codeql) | Defensive static analysis candidates. Semgrep engine and rules have separate licensing considerations. CodeQL CLI usage and redistribution have separate terms from the query libraries. Both would require tool/version, language coverage, and false-positive evaluation. |
| [Gitleaks](https://github.com/gitleaks/gitleaks), [OSV-Scanner](https://github.com/google/osv-scanner), [Trivy](https://github.com/aquasecurity/trivy), [ZAP](https://github.com/zaproxy/zaproxy) | Gitleaks provides secret matching. OSV-Scanner and Trivy depend on advisory coverage and database freshness. ZAP is a separate web security runtime. No new scanner binary was packaged or executed. Record engine and rule/database versions if evaluating a defensive integration later. |

## Updated repository chat path

```mermaid
flowchart LR
  A["Local GitHub clone"] --> B["File index and dependency graph"]
  B --> C["BM25, hashed vectors and symbol matching"]
  C --> D["Bounded candidate reads"]
  D --> E["AST spans or matched line windows"]
  E --> F["Redaction and line citations"]
  F --> G["Configured model, sync or streamed"]
```

The chat prompts reuse one ranked file result set per question. Selected files must be in the analyzed inventory. Reads reject traversal, symlinks and common private credential paths, plus binary or oversized files. A bounded process cache holds up to 128 files' AST ranges, with 2,048 ranges per file and no cached source bodies. Up to five redacted excerpts are serialized within the evidence budget. Native OpenAI, Anthropic and Gemini adapters also supply an untrusted-data policy through their system fields. Compatible gateways retain their existing request shape. [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) · [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages/create) · [Gemini Generate Content API](https://ai.google.dev/api/generate-content)

Repository context can still contain sensitive material or deceptive text. Secret patterns are incomplete, citations are requested in prompts rather than validated against every generated claim, and model behavior remains unverified with live providers. Excerpts reference the locally read file; changed files may differ from the original graph snapshot.

## Archify/REA reverse-engineering adaptation

Archify was cloned from [`tt-a1i/archify`](https://github.com/tt-a1i/archify) and its README/design contract was reviewed. Its trustworthy diagram model is a typed JSON intermediate representation, automatic relationship-aware placement, validation receipts, source-pinned evidence, and explicit separation between authored facts and viewer state. REA was cloned from [`morluto/rea`](https://github.com/morluto/rea) and its `reverse-engineer-anything` skill and JavaScript analysis modules were reviewed. REA's relevant pattern is an Evidence record containing a semantic graph, source locations, coverage and unknowns; runtime observation is a separate mode and is not implied by static analysis.

The host's REA CLI could not analyze the Archify checkout because the installed Node runtime is `22.19.0`, while REA `7.0.0` requires Node `22.23.4+` (or Node 24/26). No unsupported runtime bypass or engine installation was performed. Aliya now implements the repository-safe part of that workflow locally: Babel AST evidence is bounded to JavaScript/TypeScript files, merged with the existing import/capability/risk graph, and shown in Architecture Flow Explorer as an evidence ledger. The UI reports verified edge types and coverage alongside explicit limitations; it does not claim runtime execution, decompilation, binary behavior, or production reachability.

The explorer's new **Evidence ledger** uses these real observations:

- AST-parsed symbols, imports, dynamic imports, re-exports, calls and route declarations with source locations.
- Resolved module relationships and call matches merged into the semantic graph.
- Capability signatures, risk signals, and flow-specific verified-edge counts.
- Unknowns for runtime execution, reflection, generated code, native extensions and environment-controlled branches.

This is intentionally a static-source mode. A future runtime/reverse-engineering provider can attach its own Evidence record without overwriting these observations; the UI contract already keeps observations and unknowns separate.

As a read-only sanity check, the bounded AST engine parsed 458 Archify JavaScript/TypeScript files and recorded 2,734 relationships: 1,414 dependencies, 1,199 function-call links, 92 dynamic imports, and 29 re-exports. These counts describe the checkout's static source graph only; they are not REA runtime observations or proof that every path executes.

## Run and verify

```sh
npm install
npm start
node --test test-code-evidence.js
node test-rag-quality.js --assert
node test-architecture-flows.js --assert
node test-architecture-risks.js --assert
node test-health-score.js
```

Start with `ALIYA_AI_SOURCE_EXCERPTS=0 npm start` on macOS/Linux to suppress source excerpts in chat. Repository metadata and conversation history still go to the chosen provider. A configured local provider keeps inference local. No vector DB, Docker or new account is required for repository retrieval.

### Measured excerpt benchmark

Node 22.19.0 on an arm64 Mac with 8 GiB RAM. Six known-symbol queries use the same six real Aliya source files for both selectors. File selection and model generation are outside this microbenchmark.

| Selector | Definition present in returned excerpt | Total selection time |
| --- | --- | --- |
| Original first-lines selector | 0/6 | 0.95 ms |
| AST-aware, cold | 6/6 | 55.36 ms |
| AST-aware, cached | 6/6 | 5.88 ms |

These are single-run timings and include no network calls. A separate run of the test process reached about 79 MiB maximum RSS. The four new tests passed, as did the available RAG, architecture flow/risk and health-score checks. The existing prompt-quality suite passed all 14 checks against the cached Aliya AI clone. Existing suites skipped external fixture clones that were absent. Full-app peak memory, p95 retrieval, Recall@K, MRR, generated-citation correctness and security precision remain unmeasured. The benchmark favors known symbols in later portions of files and should not be generalized to natural language search.

### Files changed for this implementation

- `server/code-evidence.js` and `test-code-evidence.js` add the extractor and controlled checks.
- `server/reverse-engineering.js` and `test-reverse-engineering.js` add the bounded AST evidence graph and Architecture Flow Explorer ledger.
- `server/architecture-intelligence.js` and `server/repo-analyzer.js` merge AST relationship evidence into the graph; `client/src/components/FlowExplorerPanel.jsx`, `client/src/components/LayeredFlowView.jsx`, and `client/src/App.css` render the evidence methods, edge semantics, limitations, and dark security-office styling.
- `server/ai-context.js`, `server/ai.js` and `test-prompt-quality.js` integrate the excerpt and policy changes into existing chat paths.
- `package.json`, `package-lock.json` and their counterparts in `scripts/server-runtime/` pin the parser for both startup modes.
- `README.md` and this audit describe configuration, evidence handling and coverage.

The next measurements should use a versioned, multi-language query set with labeled spans, relevance metrics, and citation verification on generated output. Benchmark cold and incremental indexes before selecting a dense model or vector store. Expand the existing 3D graph with separately labeled defensive evidence and impact annotations only after the underlying relationships have validated provenance.
