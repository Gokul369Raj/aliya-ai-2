const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { AGENTS, redact, scanAgent, scanWebsiteAssets } = require("./server/security-checks");
const SKILLS = require("./server/security-skill-registry.json");
const { TOOLS, executionPolicy } = require("./server/security-tooling");
const { CAPABILITIES, canRun } = require("./server/bughunter-capabilities");
const {
  normalizeRepo,
  normalizeSite,
  isPublicAddress,
  collectFiles,
} = require("./server/security-sources");
const {
  createOfficeService,
  securityRouter,
  TERMINAL,
} = require("./server/security-office");
const express = require("express");
const { once } = require("node:events");
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function temporary(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aliya-office-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
async function finished(service, id) {
  for (let i = 0; i < 300; i++) {
    const scan = await service.get(id);
    if (TERMINAL.has(scan.status)) {
      await service.settled(id);
      return scan;
    }
    await delay(10);
  }
  throw new Error("Scan did not terminate");
}
const fixtureFiles = [
  {
    path: "server.js",
    content: `const query = req.query;\nexec(req.query.command);\napp.use(cors());\nconst html = data;\nnode.innerHTML = html;\nconst token = jwt.decode(input);\ncatch (error) {}\n`,
  },
  { path: "package.json", content: '{"dependencies":{"example":"*"}}' },
  { path: "tests/sample.test.js", content: "eval(input);" },
];
const mockSources = {
  cloneForReview: async () => "a".repeat(40),
  collectFiles: async () => ({
    files: fixtureFiles,
    bytes: 400,
    skipped: 0,
    limited: false,
  }),
  readWebsite: async (url) => ({
    url,
    status: 200,
    body: "<html>Hello</html>",
    headers: {},
    bytes: 18,
    truncated: false,
  }),
};
const input = {
  repoUrl: "https://github.com/example/project",
  siteUrl: "https://example.com",
  authorized: true,
};

test("roster has twelve unique personalities including boss, reviewer and writer", () => {
  assert.equal(AGENTS.length, 12);
  assert.equal(new Set(AGENTS.map((a) => a.id)).size, 12);
  assert.equal(AGENTS[0].id, "atlas");
  assert.ok(AGENTS.every((a) => a.personality && a.task));
});
test("skill registry is permission-aware and keeps high-risk capabilities disabled", () => {
  assert.ok(SKILLS.length >= 5);
  assert.equal(new Set(SKILLS.map((skill) => skill.id)).size, SKILLS.length);
  assert.ok(SKILLS.every((skill) => skill.inputSchema && skill.outputSchema));
  assert.ok(SKILLS.some((skill) => skill.enabled === true));
  for (const skill of SKILLS.filter((entry) => entry.risk === "high")) {
    assert.equal(skill.enabled, false);
    assert.ok(skill.disabledReason);
    assert.ok(skill.permissions.includes("explicit-lab-authorization") || skill.permissions.includes("explicit-active-authorization"));
  }
});
test("linked website assets detect Telegram exposure without retaining the raw token", () => {
  const findings = scanWebsiteAssets([
    {
      url: "https://example.com/assets/site.js",
      body: "const botId = '1234567890:abcdefghijklmnopqrstuvwxyz123456789'; fetch('https://api.telegram.org/bot'+botId+'/sendMessage'); const chatId = '123';",
    },
  ]);
  assert.equal(findings.length, 2);
  assert.ok(findings.some((f) => f.severity === "high"));
  assert.ok(findings.every((f) => !f.evidence.snippet.includes("abcdefghijklmnopqrstuvwxyz")));
});
test("security tool adapters are registered but cannot execute without worker authorization", () => {
  assert.deepEqual(new Set(TOOLS.map((tool) => tool.id)), new Set(["semgrep", "gitleaks", "osv-scanner", "trivy", "zap", "playwright"]));
  for (const tool of TOOLS) assert.equal(tool.enabled, false);
  assert.equal(executionPolicy("zap", {}).allowed, false);
  assert.equal(executionPolicy("semgrep", { workerId: "w", authorizationId: "a", expectedAuthorizationId: "a" }).allowed, false);
});
test("Claude BugHunter passive capabilities are enabled while active probes remain gated", () => {
  assert.ok(CAPABILITIES.some((entry) => entry.id === "recon.javascript" && entry.enabled));
  assert.ok(CAPABILITIES.some((entry) => entry.id === "active.rce" && !entry.enabled));
  assert.equal(canRun("recon.headers").allowed, true);
  assert.equal(canRun("active.injection").allowed, false);
  assert.equal(canRun("active.injection", { workerId: "w", authorizationId: "a", targetAllowlisted: true }).allowed, false);
});
test("high-impact BugHunter checks are registered individually and disabled by default", () => {
  const ids = new Set(CAPABILITIES.map((entry) => entry.id));
  for (const id of [
    "active.bruteforce-rate-limit",
    "active.ssrf-metadata",
    "active.sqli-xss",
    "active.file-upload",
    "active.race-condition",
    "active.auth-mfa",
    "active.deserialization",
    "active.http-smuggling",
  ]) {
    assert.ok(ids.has(id));
    assert.equal(CAPABILITIES.find((entry) => entry.id === id).enabled, false);
  }
});
test("repo validation rejects unexpected protocols, credentials, paths and query parameters", () => {
  assert.equal(
    normalizeRepo("https://github.com/org/project.git"),
    "https://github.com/org/project.git",
  );
  for (const url of [
    "http://github.com/a/b",
    "https://github.com/a/b/tree/main",
    "https://evil.test/a/b",
    "https://user:pass@github.com/a/b",
    "file:///tmp/a",
    "https://github.com/a/b?x=1",
    "https://github.com/a/-b",
  ])
    assert.throws(() => normalizeRepo(url), url);
});
test("website and IP guards block local, metadata, mapped and reserved destinations", () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "192.0.2.1",
    "198.51.100.2",
    "203.0.113.1",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
    "2002:7f00:1::",
    "2001::1",
    "2001:0000:0000:0000:0000:0000:0000:0001",
    "3fff::1",
  ])
    assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  for (const url of [
    "http://localhost",
    "http://127.1",
    "http://2130706433",
    "http://[::1]",
    "http://example.com:8000",
    "https://user:pass@example.com",
    "ftp://example.com",
    "https://example.com?token=secret",
    "http://app.internal",
  ])
    assert.throws(() => normalizeSite(url), url);
});
test("source patterns preserve source lines and never declare a verified vulnerability", () => {
  const nova = scanAgent("nova", fixtureFiles, null);
  assert.equal(nova.findings[0].evidence.line, 2);
  assert.equal(nova.findings[0].status, "needs-review");
  assert.equal(nova.findings[0].severity, "high");
  assert.equal(
    nova.findings.find((f) => f.evidence.file.startsWith("tests/")).severity,
    "info",
  );
  assert.equal(
    scanAgent(
      "nova",
      [{ path: "safe.js", content: "// eval(input);\nJSON.parse(input);" }],
      null,
    ).findings.length,
    0,
  );
});
test("missing security headers are observations, not high-severity vulnerabilities", () => {
  const result = scanAgent("harbor", [], {
    url: "https://example.com",
    status: 200,
    headers: {},
    body: "",
    bytes: 0,
  });
  assert.equal(result.findings.length, 4);
  assert.ok(
    result.findings.every(
      (f) => f.severity === "info" && f.status === "observed",
    ),
  );
});
test("credentials are redacted from code, JSON and multiline key material", () => {
  const token = "ghp_" + "a".repeat(30);
  for (const value of [
    `const token = '${token}'`,
    'const apiKey = "abcdef-secret"',
    '{"apiKey":"abcdef-secret"}',
    "-----BEGIN PRIVATE KEY-----\nabcdef-secret\n-----END PRIVATE KEY-----",
  ]) {
    const clean = redact(value);
    assert.ok(!clean.includes("abcdef-secret"));
    assert.ok(!clean.includes(token));
    assert.ok(clean.includes("REDACTED"));
  }
});
test("collection skips symlinks, binary files, generated directories and oversized files", async (t) => {
  const root = await temporary(t);
  await fs.mkdir(path.join(root, "node_modules"));
  await fs.writeFile(path.join(root, "node_modules", "bad.js"), "eval(input)");
  await fs.writeFile(path.join(root, "good.js"), "console.log(1)");
  await fs.writeFile(path.join(root, "binary.js"), "\0bad");
  await fs.writeFile(path.join(root, "huge.js"), "x".repeat(300001));
  await fs.symlink("/etc/passwd", path.join(root, "outside.js"));
  const result = await collectFiles(root, new AbortController().signal);
  assert.deepEqual(
    result.files.map((f) => f.path),
    ["good.js"],
  );
  assert.equal(result.skipped, 3);
});
test("complete mission runs real checks and persists without credentials", async (t) => {
  const root = await temporary(t);
  const service = createOfficeService(root, { sources: mockSources });
  const created = await service.create(input);
  const scan = await finished(service, created.id);
  assert.equal(scan.status, "complete");
  assert.equal(scan.progress, 100);
  assert.equal(scan.agents.filter((a) => a.status === "complete").length, 12);
  assert.ok(scan.findings.length > 5);
  assert.equal(scan.mode, "deterministic");
  assert.ok(scan.agents.every((a) => a.aiStatus === "disabled"));
  assert.ok(scan.events.some((e) => e.kind === "briefing"));
  assert.ok(scan.events.some((e) => e.kind === "report"));
  const restored = createOfficeService(root);
  assert.equal(
    (await restored.get(scan.id)).findings.length,
    scan.findings.length,
  );
  assert.equal((await restored.list()).length, 1);
});
test("AI specialists overlap, then reviewer and reporter receive grounded context", async (t) => {
  const root = await temporary(t);
  let concurrent = 0,
    max = 0;
  const order = [];
  const service = createOfficeService(root, {
    sources: mockSources,
    review: async (agent, context) => {
      concurrent++;
      max = Math.max(max, concurrent);
      order.push(agent.id);
      assert.ok(context.scope);
      await delay(10);
      concurrent--;
      return `${agent.name}: supplied evidence reviewed; validation needed.`;
    },
  });
  const created = await service.create({
    ...input,
    useAI: true,
    ai: { provider: "openai", apiKey: "super-secret-test-key" },
  });
  const scan = await finished(service, created.id);
  assert.equal(scan.status, "complete");
  assert.equal(max, 9);
  assert.equal(order.length, 12);
  assert.deepEqual(order.slice(-3), ["lens", "memo", "atlas"]);
  assert.ok(scan.agents.every((a) => a.aiStatus === "complete"));
  const saved = await fs.readFile(path.join(root, `${scan.id}.json`), "utf8");
  assert.ok(!saved.includes("super-secret-test-key"));
});
test("failed AI review preserves deterministic evidence and marks partial result", async (t) => {
  const root = await temporary(t);
  const service = createOfficeService(root, {
    sources: mockSources,
    review: async () => {
      throw new Error("provider failure");
    },
  });
  const created = await service.create({
    ...input,
    useAI: true,
    ai: { provider: "openai", apiKey: "fake" },
  });
  const scan = await finished(service, created.id);
  assert.equal(scan.status, "partial");
  assert.ok(scan.findings.length);
  assert.ok(scan.agents.every((a) => a.aiStatus === "failed"));
});
test("website-only mission skips source-only agents honestly", async (t) => {
  const root = await temporary(t);
  const service = createOfficeService(root, { sources: mockSources });
  const created = await service.create({ ...input, repoUrl: "" });
  const scan = await finished(service, created.id);
  assert.equal(scan.status, "complete");
  assert.equal(scan.coverage.files, 0);
  for (const id of ["cipher", "nova", "vault", "patch"])
    assert.equal(scan.agents.find((a) => a.id === id).status, "skipped");
});
test("one target failing yields partial coverage; both failing cannot report success", async (t) => {
  const root = await temporary(t);
  const fail = async () => {
    throw new Error("unreachable");
  };
  const service = createOfficeService(root, {
    sources: { ...mockSources, readWebsite: fail },
  });
  let created = await service.create(input);
  let scan = await finished(service, created.id);
  assert.equal(scan.status, "partial");
  assert.equal(scan.coverage.website, "failed");
  const service2 = createOfficeService(path.join(root, "second"), {
    sources: { ...mockSources, cloneForReview: fail, readWebsite: fail },
  });
  created = await service2.create(input);
  scan = await finished(service2, created.id);
  assert.equal(scan.status, "failed");
  assert.equal(scan.findings.length, 0);
});
test("cancel aborts collection, prevents later reviews and retains terminal status", async (t) => {
  const root = await temporary(t);
  let reviewed = false;
  const service = createOfficeService(root, {
    sources: {
      ...mockSources,
      cloneForReview: async (_url, _dest, signal) => {
        await delay(50);
        signal.throwIfAborted();
        return "a".repeat(40);
      },
    },
    review: async () => {
      reviewed = true;
    },
  });
  const created = await service.create({ ...input, siteUrl: "" });
  await service.cancel(created.id);
  const scan = await finished(service, created.id);
  assert.equal(scan.status, "cancelled");
  assert.equal(reviewed, false);
  assert.ok(
    scan.agents.every((a) => a.status !== "working" && a.status !== "waiting"),
  );
});
test("authorization and at least one target are required", async (t) => {
  const service = createOfficeService(await temporary(t), {
    sources: mockSources,
  });
  await assert.rejects(
    service.create({ ...input, authorized: false }),
    /permission/,
  );
  await assert.rejects(
    service.create({ ...input, repoUrl: "", siteUrl: "" }),
    /Add a repository/,
  );
  await assert.rejects(
    service.create({ ...input, useAI: true, ai: {} }),
    /API key/,
  );
});
test("server restart turns unfinished missions into interrupted reports", async (t) => {
  const root = await temporary(t);
  const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  await fs.writeFile(
    path.join(root, `${id}.json`),
    JSON.stringify({
      id,
      status: "running",
      phase: "investigating",
      createdAt: new Date().toISOString(),
      scope: {},
      agents: [{ status: "working" }],
      findings: [],
      limitations: [],
    }),
  );
  const service = createOfficeService(root);
  const scan = await service.get(id);
  assert.equal(scan.status, "interrupted");
  assert.equal(scan.agents[0].status, "interrupted");
});
test("API rejects cross-site origins and DNS-rebinding Host headers", async (t) => {
  const service = createOfficeService(await temporary(t), {
    sources: mockSources,
  });
  const app = express();
  app.use(express.json());
  app.use("/api/security", securityRouter(service));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/security`;
  assert.equal((await fetch(`${base}/agents`)).status, 200);
  assert.equal(
    (
      await fetch(`${base}/scans`, {
        headers: { Origin: "https://evil.example" },
      })
    ).status,
    403,
  );
  const hostStatus = await new Promise((resolve, reject) =>
    require("http")
      .get(`${base}/agents`, { headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
      .on("error", reject),
  );
  assert.equal(hostStatus, 403);
  const response = await fetch(`${base}/scans`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.equal(response.status, 202);
  const created = await response.json();
  await finished(service, created.id);
  assert.equal((await fetch(`${base}/scans/${created.id}`)).status, 200);
  assert.equal((await fetch(`${base}/scans/unknown`)).status, 404);
});

test("AI candidates require an exact provided source line and remain unverified", () => {
  const {
    buildAgentContext,
    validateAiCandidates,
  } = require("./server/security-checks");
  const context = buildAgentContext("nova", fixtureFiles, []);
  assert.ok(context.some((c) => c.file === "server.js"));
  const candidate = {
    title: "Request-driven command",
    file: "server.js",
    line: 2,
    evidence: "exec(req.query.command);",
    severity: "high",
    rationale: "Request input reaches execution; trace route access.",
    fix: "Use a shell-free allowlisted operation.",
  };
  const accepted = validateAiCandidates("nova", [candidate], context);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].status, "needs-review");
  assert.equal(accepted[0].confidence, "ai-hypothesis");
  assert.equal(
    validateAiCandidates(
      "nova",
      [
        { ...candidate, line: 999 },
        { ...candidate, file: "nonexistent.js" },
        { ...candidate, evidence: "invented code" },
      ],
      context,
    ).length,
    0,
  );
});
test("AI output cannot inject invented findings into a mission", async (t) => {
  const root = await temporary(t);
  const service = createOfficeService(root, {
    sources: mockSources,
    review: async () => ({
      review: "Review completed with limitations.",
      candidates: [
        {
          title: "Invented",
          file: "imaginary.js",
          line: 1,
          evidence: "bad()",
          severity: "high",
          rationale: "fake",
          fix: "fake",
        },
      ],
    }),
  });
  const created = await service.create({
    ...input,
    useAI: true,
    ai: { provider: "openai", apiKey: "fake" },
  });
  const scan = await finished(service, created.id);
  assert.ok(scan.findings.every((f) => f.title !== "Invented"));
  assert.ok(
    scan.agents.some((a) => a.notes.some((n) => n.includes("omitted"))),
  );
});
test("website requests pin the checked IP and revalidate each redirect", async (t) => {
  const dns = require("dns/promises");
  const https = require("https");
  const { EventEmitter } = require("events");
  const { readWebsite } = require("./server/security-sources");
  let resolved = 0;
  let requested = 0;
  let pinned;
  t.mock.method(dns, "lookup", async () => {
    resolved++;
    return [{ address: resolved === 1 ? "8.8.8.8" : "127.0.0.1", family: 4 }];
  });
  t.mock.method(https, "get", (_url, options, callback) => {
    requested++;
    options.lookup("example.com", {}, (_err, address) => {
      pinned = address;
    });
    const req = new EventEmitter();
    req.setTimeout = () => req;
    req.destroy = (err) => req.emit("error", err);
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = 302;
      res.headers = { location: "/next" };
      res.resume = () => {};
      callback(res);
    });
    return req;
  });
  await assert.rejects(
    readWebsite("https://example.com", new AbortController().signal),
    /private/,
  );
  assert.equal(pinned, "8.8.8.8");
  assert.equal(resolved, 2);
  assert.equal(requested, 1);
});
test("website collection refuses redirects to a different owner", async (t) => {
  const dns = require("dns/promises");
  const https = require("https");
  const { EventEmitter } = require("events");
  const { readWebsite } = require("./server/security-sources");
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  t.mock.method(https, "get", (_url, _options, callback) => {
    const req = new EventEmitter();
    req.setTimeout = () => req;
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = 302;
      res.headers = { location: "https://elsewhere.example" };
      res.resume = () => {};
      callback(res);
    });
    return req;
  });
  await assert.rejects(
    readWebsite("https://example.com", new AbortController().signal),
    /leaves the supplied host/,
  );
});
