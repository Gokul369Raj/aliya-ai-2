const path = require("path");
const crypto = require("crypto");
const AGENTS = require("./security-agents.json");
const REGISTRY = require("./security-agent-registry.json");
const REGISTRY_BY_ID = new Map(REGISTRY.map((entry) => [entry.id, entry]));
for (const agent of AGENTS) Object.assign(agent, REGISTRY_BY_ID.get(agent.id) || {});

function redact(value = "") {
  return String(value)
    .replace(
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?(?:-----END [^-]+-----|$)/g,
      "[REDACTED PRIVATE KEY]",
    )
    .replace(
      /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,})\b/g,
      "[REDACTED TOKEN]",
    )
    .replace(/\b\d{6,}:[A-Za-z0-9_-]{20,}\b/g, "[REDACTED TELEGRAM TOKEN]")
    .replace(
      /((?:password|passwd|secret|api[_-]?key|access[_-]?token|authorization)["'`]?\s*[=:]\s*)["'`][^"'`\n]+["'`]/gi,
      '$1"[REDACTED]"',
    )
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/g, "$1[REDACTED]@")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]");
}

const RULES = [
  [
    "cipher",
    "jwt-decode",
    "JWT decoded without verification in this call",
    "medium",
    /\bjwt\.decode\s*\(/,
    "Use signature verification with an explicit algorithm allowlist; trace whether this decoded data is trusted.",
    "CWE-347",
  ],
  [
    "cipher",
    "weak-hash",
    "Weak hash algorithm selected",
    "low",
    /\bcreateHash\s*\(\s*['"](?:md5|sha1)['"]/,
    "Use a modern hash for security-sensitive operations; use a password KDF for passwords. Non-security checksums may be acceptable.",
    "CWE-328",
  ],
  [
    "cipher",
    "insecure-cookie",
    "Cookie protection explicitly disabled",
    "medium",
    /\b(?:httpOnly|secure)\s*:\s*false\b/,
    "Enable HttpOnly and Secure on authentication cookies and choose a suitable SameSite policy.",
    "CWE-614",
  ],
  [
    "nova",
    "dynamic-eval",
    "Dynamic code execution sink",
    "medium",
    /\b(?:eval|new\s+Function)\s*\(/,
    "Trace input provenance and replace dynamic execution with a parser or explicit dispatch.",
    "CWE-95",
  ],
  [
    "nova",
    "shell-input",
    "Request data passed to a shell execution call",
    "high",
    /\bexec(?:Sync)?\s*\([^\n]*(?:req\.(?:query|body|params)|request\.(?:args|form))/,
    "Use an argument-array process API with shell disabled and allowlist expected inputs. Confirm reachability before treating this as exploitable.",
    "CWE-78",
  ],
  [
    "nova",
    "sql-concat",
    "SQL query constructed with interpolation",
    "medium",
    /\b(?:query|execute)\s*\(\s*(?:`[^`\n]*\$\{|['"][^'"\n]*['"]\s*\+)/,
    "Bind parameters instead of concatenating values. Inspect query-builder escaping and input reachability.",
    "CWE-89",
  ],
  [
    "pixel",
    "html-sink",
    "Direct HTML rendering sink",
    "medium",
    /(?:\.innerHTML\s*=|dangerouslySetInnerHTML\s*=|\.insertAdjacentHTML\s*\()/,
    "Check whether untrusted content reaches this sink; use safe text rendering or a maintained HTML sanitizer.",
    "CWE-79",
  ],
  [
    "pixel",
    "token-storage",
    "Authentication-like value stored in browser storage",
    "low",
    /\b(?:localStorage|sessionStorage)\.setItem\s*\(\s*['"][^'"]*(?:token|password|secret|auth)[^'"]*['"]/i,
    "Review token lifetime and XSS exposure. Prefer HttpOnly cookies where appropriate to the application.",
    "CWE-922",
  ],
  [
    "vault",
    "private-key",
    "Private key marker committed in source",
    "high",
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    "Confirm whether the material is a real credential or fixture; rotate exposed credentials and remove them from history.",
    "CWE-798",
  ],
  [
    "vault",
    "token-pattern",
    "Credential-shaped token in source",
    "high",
    /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,})\b/,
    "Validate ownership without using the token. If real, revoke it, use a secret store and clean repository history.",
    "CWE-798",
  ],
  [
    "relay",
    "wildcard-cors",
    "Wildcard cross-origin policy",
    "low",
    /(?:['"]Access-Control-Allow-Origin['"]\s*[:,]\s*['"]\*['"]|\borigin\s*:\s*['"]\*['"]|\bcors\(\s*\))/i,
    "Review whether public cross-origin access is intended. Use a specific origin allowlist for sensitive endpoints.",
    "CWE-942",
  ],
  [
    "relay",
    "request-redirect",
    "Redirect destination taken from request data",
    "medium",
    /\bres\.redirect\s*\([^\n]*req\.(?:query|body|params)/,
    "Resolve redirects against a trusted origin and allowlist allowed destinations.",
    "CWE-601",
  ],
  [
    "relay",
    "request-fetch",
    "Outbound request receives request-controlled input",
    "medium",
    /\b(?:fetch|axios\.get)\s*\(\s*req\.(?:query|body|params)/,
    "Validate destination scheme, host and resolved IP, including every redirect; prevent private-network requests.",
    "CWE-918",
  ],
  [
    "harbor",
    "tls-disabled",
    "TLS certificate verification disabled",
    "high",
    /(?:rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0)/,
    "Keep certificate validation enabled; configure trusted CA certificates for private services.",
    "CWE-295",
  ],
  [
    "harbor",
    "debug-mode",
    "Debug mode explicitly enabled",
    "low",
    /\b(?:debug|DEBUG)\s*[:=]\s*(?:True|true)\b/,
    "Ensure this setting cannot reach production and avoid exposing stack traces to users.",
    "CWE-489",
  ],
  [
    "pulse",
    "empty-catch",
    "Empty exception handler",
    "low",
    /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    "Handle or document the expected failure; silent errors can hide broken flows.",
    "CWE-390",
  ],
  [
    "pulse",
    "sync-process",
    "Synchronous process call in application code",
    "low",
    /\b(?:execSync|spawnSync)\s*\(/,
    "Check whether this runs in a request handler; prefer asynchronous work to avoid blocking other requests.",
    "CWE-400",
  ],
];

// These are deterministic checks performed by the Security Office workers.
// They are recorded as IDs so the exported report can show exactly what ran;
// they are not claims that an external CLI or an active exploit was executed.
const CHECKS_BY_AGENT = {
  scout: ["repo.file-inventory", "http.response-collection", "http.public-dns-policy"],
  cipher: ["repo.auth-and-crypto-patterns"],
  nova: ["repo.command-and-query-sinks"],
  pixel: ["repo.browser-sink-patterns", "http.mixed-content-observation"],
  vault: ["repo.credential-patterns", "http.javascript-asset-secrets"],
  patch: ["repo.manifest-inventory", "repo.lockfile-presence"],
  relay: ["http.redirect-host-boundary", "http.cors-and-framing"],
  harbor: ["http.headers-and-tls"],
  pulse: ["http.error-status-and-stack-trace"],
  lens: ["evidence.deduplicate-and-source-check"],
  memo: ["report.remediation-summary", "report.local-retention"],
  atlas: ["mission.scope-and-dispatch", "mission.final-status"],
};

function finding(agentId, rule, title, severity, evidence, fix, extra = {}) {
  const id = crypto
    .createHash("sha256")
    .update(`${rule}:${evidence.file || evidence.url}:${evidence.line || ""}`)
    .digest("hex")
    .slice(0, 14);
  return {
    id,
    agentId,
    rule,
    title,
    severity,
    status: "needs-review",
    confidence: "pattern",
    evidence,
    fix,
    ...extra,
  };
}
function scanAgent(agentId, files, site) {
  const findings = [];
  const notes = [];
  const sourceFiles = files.filter(
    (f) =>
      /\.(?:[cm]?[jt]sx?|py|php|rb|go|java|ya?ml|toml|env)$/i.test(f.path) ||
      /(?:^|\/)\.env(?:\.|$)/.test(f.path),
  );
  for (const file of sourceFiles) {
    const fixture =
      /(?:^|\/)(?:tests?|__tests__|fixtures?|examples?|mocks?)(?:\/|\.)|\.(?:test|spec)\./i.test(
        file.path,
      );
    const lines = file.content.split("\n");
    lines.forEach((line, index) => {
      if (/^\s*(?:\/\/|#|\*|\/\*)/.test(line)) return;
      for (const [agent, rule, title, severity, pattern, fix, cwe] of RULES) {
        if (agent !== agentId || !pattern.test(line) || findings.length >= 80)
          continue;
        findings.push(
          finding(
            agentId,
            rule,
            title,
            fixture ? "info" : severity,
            {
              file: file.path,
              line: index + 1,
              snippet: redact(line.trim()).slice(0, 280),
            },
            fix,
            {
              cwe,
              context: fixture
                ? "Test/example context: likely intentional; inspect before reporting."
                : "Static pattern only. Input flow, reachability and impact have not been demonstrated.",
            },
          ),
        );
      }
    });
  }
  if (agentId === "scout") {
    const routes = files.reduce(
      (sum, file) =>
        sum +
        (
          file.content.match(
            /\b(?:app|router)\.(?:get|post|put|patch|delete)\s*\(/g,
          ) || []
        ).length,
      0,
    );
    notes.push(
      `${files.length} text files inspected; ${routes} Express-style route declarations found. This is a partial surface inventory.`,
    );
    if (site)
      notes.push(
        `Observed HTTP ${site.status} at ${site.url}. ${site.bytes} response bytes read.`,
      );
  }
  if (agentId === "patch") {
    const manifests = files.filter(
      (f) => path.basename(f.path) === "package.json",
    );
    let count = 0;
    for (const file of manifests) {
      try {
        const pkg = JSON.parse(file.content);
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        count += Object.keys(deps).length;
        const dir = path.posix.dirname(file.path);
        if (
          Object.keys(deps).length &&
          !files.some(
            (f) =>
              path.posix.dirname(f.path) === dir &&
              /^(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(
                path.basename(f.path),
              ),
          )
        ) {
          findings.push(
            finding(
              agentId,
              "lockfile-not-observed",
              "No adjacent dependency lockfile in inspected files",
              "info",
              {
                file: file.path,
                line: 1,
                snippet:
                  "Dependency manifest found; an adjacent lockfile was not in the inspected text set.",
              },
              "Check workspace-root lockfiles and excluded/oversized files before adding a lockfile. Commit the appropriate lockfile for reproducible installs.",
              {
                context:
                  "Coverage observation; not a known dependency vulnerability.",
              },
            ),
          );
        }
        for (const [name, version] of Object.entries(deps)) {
          if (version === "*" || version === "latest")
            findings.push(
              finding(
                agentId,
                `unpinned-${name}`,
                `Unbounded dependency version: ${name}`,
                "low",
                {
                  file: file.path,
                  line:
                    file.content
                      .split("\n")
                      .findIndex((l) => l.includes(`"${name}"`)) + 1,
                  snippet: `${name}: ${version}`,
                },
                "Use an intentional version range and lockfile.",
                {
                  context:
                    "Version hygiene only. No advisory database lookup was performed.",
                },
              ),
            );
        }
      } catch {
        notes.push(`Could not parse ${file.path}.`);
      }
    }
    notes.push(
      `${manifests.length} npm manifests, ${count} dependency declarations. CVE/advisory lookup is not included; dependency vulnerabilities remain unverified.`,
    );
  }
  if (site && agentId === "harbor") {
    if (site.url.startsWith("http:"))
      findings.push(
        finding(
          agentId,
          "http-transport",
          "Final response uses unencrypted HTTP",
          "medium",
          { url: site.url, snippet: "Final response protocol: http:" },
          "Serve the application over HTTPS and redirect HTTP requests.",
          {
            status: "observed",
            confidence: "response",
            context:
              "Transport observation for this URL; sensitive data exposure was not tested.",
          },
        ),
      );
    const expected = ["content-security-policy", "x-content-type-options", "x-frame-options"];
    if (site.url.startsWith("https:"))
      expected.push("strict-transport-security");
    for (const header of expected)
      if (!site.headers[header])
        findings.push(
          finding(
            agentId,
            `header-${header}`,
            `Header not observed: ${header}`,
            "info",
            {
              url: site.url,
              snippet: `${header}: absent in HTTP ${site.status} response`,
            },
            `Evaluate and configure ${header} for this application and verify across routes.`,
            {
              status: "observed",
              confidence: "response",
              context:
                "Hardening observation only; missing headers alone do not demonstrate an exploitable vulnerability.",
            },
          ),
        );
  }
  if (
    site &&
    agentId === "relay" &&
    site.headers["access-control-allow-origin"] === "*"
  )
    findings.push(
      finding(
        agentId,
        "response-cors",
        "Response permits any cross-origin reader",
        "info",
        { url: site.url, snippet: "access-control-allow-origin: *" },
        "Confirm this response is intended to be publicly readable.",
        {
          status: "observed",
          confidence: "response",
          context:
            "Credentials and cross-origin exploitability were not tested.",
        },
      ),
    );
  if (
    site &&
    agentId === "relay" &&
    site.headers["content-security-policy"] &&
    !/frame-ancestors\s+[^;]+/i.test(site.headers["content-security-policy"])
  )
    findings.push(
      finding(
        agentId,
        "frame-ancestors-missing",
        "Content-Security-Policy does not declare frame-ancestors",
        "info",
        { url: site.url, snippet: "content-security-policy: frame-ancestors directive not observed" },
        "Set an intentional frame-ancestors policy or X-Frame-Options and verify framing behavior on sensitive pages.",
        { status: "observed", confidence: "response", context: "Header observation only; browser framing was not executed." },
      ),
    );
  if (
    site &&
    agentId === "pixel" &&
    site.url.startsWith("https:") &&
    /(?:src|href)\s*=\s*['"]http:\/\//i.test(site.body)
  )
    findings.push(
      finding(
        agentId,
        "http-resource-reference",
        "HTTP URL referenced by HTTPS page",
        "low",
        {
          url: site.url,
          snippet: "An HTML src/href attribute references an http:// URL.",
        },
        "Inspect the referenced resource type; upgrade insecure embedded resources to HTTPS.",
        {
          context:
            "May be an ordinary navigation link. Browser loading and mixed-content impact are unverified.",
        },
      ),
    );
  if (site && agentId === "pulse" && site.status >= 500)
    findings.push(
      finding(
        agentId,
        "server-error",
        "Server error response observed",
        "medium",
        { url: site.url, snippet: `HTTP ${site.status}` },
        "Review server logs and reproduce the failure before assigning a root cause.",
        {
          status: "observed",
          confidence: "response",
          context:
            "A single response cannot establish persistent availability or security impact.",
        },
      ),
    );
  if (
    site &&
    agentId === "pulse" &&
    /(stack trace|stacktrace|traceback| at [A-Za-z_$][\w$]*\s*\(|exception in thread|fatal error)/i.test(site.body || "")
  )
    findings.push(
      finding(
        agentId,
        "verbose-error-body",
        "Response body contains stack-trace-like error text",
        "medium",
        { url: site.url, snippet: redact((site.body || "").match(/.{0,100}(stack trace|stacktrace|traceback|exception in thread|fatal error).{0,160}/i)?.[0] || "Stack-trace-like text observed in response body.") },
        "Disable production stack traces and return a generic error with a correlation ID; inspect server logs for the full trace.",
        { status: "observed", confidence: "response", context: "Pattern observation only; sensitive path or exploitability was not tested." },
      ),
    );
  return {
    findings,
    notes,
    checks: [
      ...(CHECKS_BY_AGENT[agentId] || []),
      ...RULES.filter((r) => r[0] === agentId).map((r) => r[1]),
    ],
  };
}
module.exports = { AGENTS, redact, scanAgent, finding };

// Each specialist gets a small, relevant source sample even when no rule fires.
function buildAgentContext(agentId, files, findings) {
  const interests = {
    scout: /route|controller|index|main|app/i,
    cipher: /auth|session|login|token|password|crypto/i,
    nova: /query|database|sql|exec|command|controller|api/i,
    pixel: /component|page|view|client|frontend|app/i,
    vault: /config|env|credential|secret|settings/i,
    patch: /package\.json|requirements|pyproject|Cargo|go\.mod/i,
    relay: /api|route|http|request|fetch|proxy/i,
    harbor: /config|docker|deploy|server|middleware/i,
    pulse: /error|handler|service|queue|server|index/i,
  };
  const selected = [];
  const keys = new Set();
  let budget = 18000;
  function add(file, fromLine = 1) {
    if (!file || budget < 250) return;
    const key = `${file.path}:${fromLine}`;
    if (keys.has(key)) return;
    const safeContent = file.content.replace(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?(?:-----END [^-]+-----|$)/g, block => block.split("\n").map(() => "[REDACTED PRIVATE KEY]").join("\n"));
    const lines = safeContent.split("\n").slice(fromLine - 1, fromLine + 54);
    const chosen = [];
    for (let i = 0; i < lines.length && budget > 0; i++) {
      const text = redact(lines[i]).slice(0, 400);
      budget -= text.length + 20;
      chosen.push({ number: fromLine + i, text });
    }
    selected.push({ file: file.path, lines: chosen });
    keys.add(key);
  }
  for (const f of findings.slice(0, 8))
    add(
      files.find((file) => file.path === f.evidence.file),
      Math.max(1, f.evidence.line - 8),
    );
  for (const file of files
    .filter((f) => (interests[agentId] || /./).test(f.path))
    .slice(0, 6))
    add(file);
  if (!selected.length)
    for (const file of files
      .filter((f) => /\.[cm]?[jt]sx?$/.test(f.path))
      .slice(0, 3))
      add(file);
  return selected;
}
function validateAiCandidates(agentId, candidates, context) {
  if (!Array.isArray(candidates)) return [];
  const findings = [];
  for (const candidate of candidates.slice(0, 5)) {
    if (
      !candidate ||
      !Number.isInteger(candidate.line) ||
      !["high", "medium", "low", "info"].includes(candidate.severity)
    )
      continue;
    if (
      ["title", "file", "evidence", "rationale", "fix"].some(
        (key) => typeof candidate[key] !== "string" || !candidate[key].trim(),
      )
    )
      continue;
    const chunk = context.find(
      (c) =>
        c.file === candidate.file &&
        c.lines?.some(
          (l) =>
            l.number === candidate.line &&
            l.text.trim() === candidate.evidence.trim(),
        ),
    );
    if (!chunk) continue;
    findings.push(
      finding(
        agentId,
        `ai-${agentId}-${candidate.title.slice(0, 100)}`,
        redact(candidate.title).slice(0, 160),
        candidate.severity,
        {
          file: candidate.file,
          line: candidate.line,
          snippet: redact(candidate.evidence).slice(0, 400),
        },
        redact(candidate.fix).slice(0, 1200),
        {
          confidence: "ai-hypothesis",
          context: `AI hypothesis with a matched source line; exploitability is unverified. ${redact(candidate.rationale).slice(0, 1200)}`,
        },
      ),
    );
  }
  return findings;
}
function scanWebsiteAssets(assets = []) {
  const findings = [];
  for (const asset of assets) {
    const body = String(asset.body || "");
    const token = body.match(/\b\d{6,}:[A-Za-z0-9_-]{20,}\b/);
    if (token)
      findings.push(
        finding(
          "vault",
          "frontend-telegram-token",
          "Telegram bot token exposed in a public JavaScript asset",
          "high",
          { url: asset.url, snippet: redact(body.slice(Math.max(0, token.index - 120), token.index + token[0].length + 120)).slice(0, 280) },
          "Revoke and rotate the bot token immediately. Remove it from frontend code and send Telegram requests through a backend secret store.",
          { cwe: "CWE-798", context: "Token pattern observed in a public client asset; token validity and abuse were not tested." },
        ),
      );
    if (/https:\/\/api\.telegram\.org\/bot/i.test(body) && /chatId\s*[:=]/i.test(body))
      findings.push(
        finding(
          "vault",
          "frontend-telegram-endpoint",
          "Frontend directly calls the Telegram Bot API",
          "medium",
          { url: asset.url, snippet: redact(body.match(/.{0,120}api\.telegram\.org\/bot.{0,180}/i)?.[0] || "Telegram Bot API endpoint found in a public asset.").slice(0, 280) },
          "Move the Bot API call to a server-side endpoint and keep bot credentials out of browser-delivered code.",
          { cwe: "CWE-522", context: "Client-side architecture observation; review alongside any exposed token finding." },
        ),
      );
  }
  return findings;
}
module.exports.buildAgentContext = buildAgentContext;
module.exports.validateAiCandidates = validateAiCandidates;
module.exports.scanWebsiteAssets = scanWebsiteAssets;
