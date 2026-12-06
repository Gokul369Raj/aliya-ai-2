const fs = require("fs/promises");
const path = require("path");
const { randomUUID } = require("crypto");
const express = require("express");
const {
  AGENTS,
  redact,
  scanAgent,
  scanWebsiteAssets,
  buildAgentContext,
  validateAiCandidates,
} = require("./security-checks");
const sourceTools = require("./security-sources");
const { validateAI, reviewWithAI } = require("./security-ai");
const SKILLS = require("./security-skill-registry.json");
const { inspectTools } = require("./security-tooling");
const { listCapabilities } = require("./bughunter-capabilities");
const { STORAGE_ROOT } = require("./constants");
const TERMINAL = new Set([
  "complete",
  "partial",
  "failed",
  "cancelled",
  "interrupted",
]);

function createOfficeService(
  root = path.join(STORAGE_ROOT, "security-office"),
  overrides = {},
) {
  const sources = { ...sourceTools, ...overrides.sources };
  const review = overrides.review || reviewWithAI;
  const scans = new Map();
  const controllers = new Map();
  const writes = new Map();
  const ready = (async () => {
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const names = (await fs.readdir(root)).filter((n) =>
      /^[a-f0-9-]+\.json$/.test(n),
    );
    for (const name of names) {
      try {
        const scan = JSON.parse(
          await fs.readFile(path.join(root, name), "utf8"),
        );
        if (!TERMINAL.has(scan.status)) {
          scan.status = "interrupted";
          scan.phase = "interrupted";
          scan.finishedAt = new Date().toISOString();
          scan.limitations.push(
            "The server restarted before this scan finished. Start a new mission to retry.",
          );
          scan.agents.forEach((a) => {
            if (!["complete", "skipped", "failed"].includes(a.status))
              a.status = "interrupted";
          });
        }
        scans.set(scan.id, scan);
      } catch {
        /* Ignore an unreadable old report; never treat it as a new scan. */
      }
    }
  })();
  function persist(scan) {
    const snapshot = JSON.stringify(scan);
    const pending = (writes.get(scan.id) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        const filename = path.join(root, `${scan.id}.json`);
        await fs.writeFile(`${filename}.tmp`, snapshot, { mode: 0o600 });
        await fs.rename(`${filename}.tmp`, filename);
      });
    writes.set(scan.id, pending);
    return pending;
  }
  function event(scan, agentId, message, kind = "update") {
    scan.events.push({
      id: scan.events.length + 1,
      at: new Date().toISOString(),
      agentId,
      message: redact(message),
      kind,
    });
    if (scan.events.length > 200) scan.events.shift();
  }
  function progress(scan) {
    scan.progress =
      scan.status === "complete" || scan.status === "partial"
        ? 100
        : Math.round(
            (scan.agents.filter((a) =>
              ["complete", "skipped", "failed"].includes(a.status),
            ).length /
              12) *
              100,
          );
  }
  async function worker(scan, agentId, task, ai, signal) {
    const agent = scan.agents.find((a) => a.id === agentId);
    signal.throwIfAborted();
    agent.status = "working";
    agent.startedAt = new Date().toISOString();
    event(scan, agentId, agent.quote, "working");
    await new Promise((resolve) => setImmediate(resolve));
    try {
      const result = await task();
      signal.throwIfAborted();
      agent.notes = result.notes || [];
      agent.checks = result.checks || [];
      scan.findings.push(...(result.findings || []));
      agent.findingCount = result.findings?.length || 0;
      if (result.skipped) {
        agent.status = "skipped";
        agent.aiStatus = "not-run";
      } else {
        if (ai) {
          agent.aiStatus = "reviewing";
          try {
            const aiResult = await review(
              agent,
              {
                scope: scan.scope,
                findings: result.findings || [],
                notes: agent.notes,
                context: result.context || [],
                limitations: scan.limitations,
              },
              ai,
              signal,
            );
            signal.throwIfAborted();
            agent.review =
              typeof aiResult === "string"
                ? redact(aiResult)
                : redact(aiResult.review || "");
            const accepted = validateAiCandidates(
              agentId,
              aiResult?.candidates,
              result.context || [],
            );
            scan.findings.push(...accepted);
            agent.findingCount += accepted.length;
            const discarded =
              (aiResult?.candidates?.length || 0) - accepted.length;
            if (discarded)
              agent.notes.push(
                `${discarded} AI candidate(s) omitted because evidence did not match a supplied source line.`,
              );
            agent.aiStatus = "complete";
          } catch (err) {
            signal.throwIfAborted();
            agent.aiStatus = "failed";
            agent.notes.push(
              err.name === "TimeoutError"
                ? "AI review timed out. Deterministic results are retained."
                : "AI review failed. Check provider, model, key or quota. Deterministic results are retained.",
            );
          }
        }
        agent.status = "complete";
      }
      agent.finishedAt = new Date().toISOString();
      event(
        scan,
        agentId,
        agent.status === "skipped"
          ? `Scope unavailable. ${agent.notes[0] || ""}`
          : `Report delivered to Atlas: ${agent.findingCount} review item${agent.findingCount === 1 ? "" : "s"}.`,
        "report",
      );
    } catch (err) {
      signal.throwIfAborted();
      agent.status = "failed";
      agent.notes = ["This specialist could not complete its checks."];
      event(scan, agentId, "Checks failed; coverage is incomplete.", "error");
    }
    progress(scan);
  }
  async function run(scan, ai, controller) {
    const signal = controller.signal;
    const checkout = path.join(root, `checkout-${scan.id}`);
    try {
      scan.status = "running";
      scan.phase = "briefing";
      scan.agents[0].status = "working";
      event(
        scan,
        "atlas",
        "Mission accepted. Scout maps the scope. Specialists, review your areas; Lens verifies evidence and Memo prepares the report.",
        "briefing",
      );
      await persist(scan);
      scan.phase = "collecting";
      let files = [];
      let site = null;
      let repoAvailable = false;
      await Promise.all([
        (async () => {
          if (!scan.scope.repoUrl) return;
          try {
            event(
              scan,
              "scout",
              "Cloning the public repository snapshot. No project code will be executed.",
            );
            scan.coverage.commit = await sources.cloneForReview(
              scan.scope.repoUrl,
              checkout,
              signal,
            );
            const collected = await sources.collectFiles(checkout, signal);
            files = collected.files;
            repoAvailable = true;
            Object.assign(scan.coverage, {
              files: files.length,
              bytes: collected.bytes,
              skipped: collected.skipped,
              limited: collected.limited,
              repository: "inspected",
            });
            if (collected.limited || collected.skipped)
              scan.limitations.push(
                `Repository coverage is bounded: ${collected.skipped} files skipped; scan limit reached: ${Boolean(collected.limited)}.`,
              );
            event(
              scan,
              "scout",
              `${files.length} text files ready. Commit ${scan.coverage.commit.slice(0, 8)}.`,
            );
          } catch (err) {
            signal.throwIfAborted();
            scan.coverage.repository = "failed";
            scan.limitations.push(
              "Repository collection failed. Check that the repository is public and reachable; clone timeout is two minutes.",
            );
            event(
              scan,
              "scout",
              "Repository collection failed; repository checks will be skipped.",
              "error",
            );
          }
        })(),
        (async () => {
          if (!scan.scope.siteUrl) return;
          try {
            site = await sources.readWebsite(scan.scope.siteUrl, signal);
            const assets = sources.readWebsiteAssets
              ? await sources.readWebsiteAssets(site, signal)
              : [];
            const assetFindings = scanWebsiteAssets(assets);
            site.assets = assets.map(({ body, ...asset }) => asset);
            site.assetFindings = assetFindings;
            scan.findings.push(...assetFindings);
            if (assets.length)
              event(scan, "vault", `${assets.length} same-host JavaScript asset${assets.length === 1 ? "" : "s"} inspected for exposed credentials.`);
            scan.coverage.website = "inspected";
            scan.coverage.response = {
              url: site.url,
              status: site.status,
              bytes: site.bytes,
              truncated: site.truncated,
            };
            if (site.truncated)
              scan.limitations.push("Website body truncated at 1 MiB.");
            event(
              scan,
              "scout",
              `Website response collected: HTTP ${site.status}.`,
            );
          } catch (err) {
            signal.throwIfAborted();
            scan.coverage.website = "failed";
            scan.limitations.push(
              `Website collection failed: ${redact(err.message).slice(0, 240)}`,
            );
            event(
              scan,
              "scout",
              "Website unavailable; website checks will be skipped.",
              "error",
            );
          }
        })(),
      ]);
      signal.throwIfAborted();
      if (!repoAvailable && !site)
        throw new Error(
          "No target could be inspected. Check the URLs and connection, then start a new mission.",
        );
      scan.phase = "investigating";
      event(
        scan,
        "atlas",
        "Evidence collected. Specialists are working together. Record leads and limitations separately.",
        "dispatch",
      );
      await Promise.all(
        AGENTS.slice(1, 10).map((agent) =>
          worker(
            scan,
            agent.id,
            async () => {
              const repoOnly = ["cipher", "nova", "vault", "patch"].includes(
                agent.id,
              );
              if (!repoAvailable && repoOnly)
                return {
                  skipped: true,
                  notes: [
                    "Repository source is unavailable for this specialist.",
                  ],
                };
              const result = scanAgent(agent.id, files, site);
              if (!repoAvailable)
                result.notes.push(
                  "Repository checks were not run; public website response only.",
                );
              if (
                !site &&
                ["scout", "pixel", "relay", "harbor", "pulse"].includes(
                  agent.id,
                )
              )
                result.notes.push("Live website checks were not run.");
              // Give each model evidence-grounded context, bounded and redacted by the AI adapter.
              result.context = ai
                ? buildAgentContext(agent.id, files, result.findings)
                : [];
              return result;
            },
            ai,
            signal,
          ),
        ),
      );
      signal.throwIfAborted();
      scan.phase = "reviewing";
      await worker(
        scan,
        "lens",
        async () => {
          const unique = [
            ...new Map(scan.findings.map((f) => [f.id, f])).values(),
          ];
          const removed = scan.findings.length - unique.length;
          scan.findings = unique.filter(
            (f) =>
              f.evidence &&
              (f.evidence.file || f.evidence.url) &&
              f.evidence.snippet,
          );
          return {
            notes: [
              `${removed} duplicate items removed. ${scan.findings.length} items have a concrete source location or HTTP observation.`,
              "No exploitation was performed. Static leads require manual reachability and impact validation.",
            ],
            checks: ["evidence.deduplicate-and-source-check"],
            context: scan.findings,
          };
        },
        ai,
        signal,
      );
      scan.phase = "reporting";
      const rank = { high: 0, medium: 1, low: 2, info: 3 };
      scan.findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
      await worker(
        scan,
        "memo",
        async () => ({
          notes: [
            `${scan.findings.length} review items across ${scan.coverage.files || 0} source files. Prioritize high-impact leads, then confirm actual reachability.`,
            "The report and agent notes are stored locally. Zero findings does not mean the target is secure.",
          ],
          checks: ["report.remediation-summary", "report.local-retention"],
          context: scan.findings,
        }),
        ai,
        signal,
      );
      await worker(
        scan,
        "atlas",
        async () => ({
          notes: [
            `Team review complete: ${scan.findings.filter((f) => f.status === "needs-review").length} review leads, ${scan.findings.filter((f) => f.status === "observed").length} response observations.`,
            "Next: reproduce relevant leads in an authorized test environment, fix confirmed causes and rescan.",
          ],
          checks: ["mission.scope-and-dispatch", "mission.final-status"],
          context: scan.agents
            .slice(1)
            .map((a) => ({
              name: a.name,
              notes: a.notes,
              review: a.review,
              aiStatus: a.aiStatus,
            })),
        }),
        ai,
        signal,
      );
      signal.throwIfAborted();
      scan.status =
        scan.coverage.repository === "failed" ||
        scan.coverage.website === "failed" ||
        scan.agents.some(
          (a) => a.status === "failed" || a.aiStatus === "failed",
        )
          ? "partial"
          : "complete";
      scan.phase = scan.status;
      scan.summary = scan.agents[0].notes.join(" ");
      event(
        scan,
        "atlas",
        scan.status === "partial"
          ? "Reports assembled with coverage gaps. Review the limitations before acting."
          : "Team, good work. Your assessment is ready. Review evidence before making changes.",
        "complete",
      );
    } catch (err) {
      scan.status = signal.aborted ? "cancelled" : "failed";
      scan.phase = scan.status;
      if (!signal.aborted) scan.error = redact(err.message).slice(0, 300);
      scan.agents.forEach((a) => {
        if (["waiting", "working"].includes(a.status))
          a.status = signal.aborted ? "cancelled" : "skipped";
        if (["waiting", "reviewing"].includes(a.aiStatus))
          a.aiStatus = signal.aborted ? "cancelled" : "not-run";
      });
      event(
        scan,
        "atlas",
        signal.aborted
          ? "Mission stopped. Completed evidence is retained."
          : scan.error,
        "error",
      );
    } finally {
      scan.finishedAt = new Date().toISOString();
      progress(scan);
      controllers.delete(scan.id);
      try {
        await persist(scan);
      } catch {
        scan.persistenceError =
          "Could not save this report to disk. Export it before closing.";
      }
      await fs.rm(checkout, { recursive: true, force: true }).catch(() => {});
    }
  }
  return {
    async create(input) {
      await ready;
      if (controllers.size >= 2) {
        const err = new Error(
          "Two missions are already running. Wait for one to finish.",
        );
        err.status = 429;
        throw err;
      }
      if (input.authorized !== true)
        throw new Error(
          "Confirm that you own the targets or have permission to review them.",
        );
      if (
        typeof input.repoUrl !== "string" ||
        typeof input.siteUrl !== "string"
      )
        throw new Error("Target URLs must be text.");
      const repoUrl = input.repoUrl.trim()
        ? sources.normalizeRepo(input.repoUrl.trim())
        : "";
      const siteUrl = input.siteUrl.trim()
        ? sources.normalizeSite(input.siteUrl.trim())
        : "";
      if (!repoUrl && !siteUrl)
        throw new Error("Add a repository or website URL.");
      const ai = input.useAI ? validateAI(input.ai) : null;
      if (input.useAI && !ai)
        throw new Error("Add an AI API key or turn off AI review.");
      const scan = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        status: "queued",
        phase: "queued",
        progress: 0,
        scope: { repoUrl, siteUrl },
        mode: ai ? "ai-assisted" : "deterministic",
        model: ai ? `${ai.provider}/${ai.model}` : null,
        coverage: {
          files: 0,
          repository: repoUrl ? "pending" : "not-requested",
          website: siteUrl ? "pending" : "not-requested",
        },
        limitations: [
          "Bounded static pattern review and one public page response. No authenticated flows, browser execution, active exploit validation or advisory database lookup.",
          "AI commentary is advisory and cannot promote a lead to a verified vulnerability.",
        ],
        agents: AGENTS.map((a) => ({
          ...a,
          status: "waiting",
          aiStatus: ai ? "waiting" : "disabled",
          findingCount: 0,
          notes: [],
        })),
        events: [],
        findings: [],
      };
      await persist(scan);
      scans.set(scan.id, scan);
      const controller = new AbortController();
      controllers.set(scan.id, controller);
      // run catches its own failures and always persists the terminal report.
      void run(scan, ai, controller);
      return scan;
    },
    async get(id) {
      await ready;
      return scans.get(id);
    },
    async list() {
      await ready;
      return [...scans.values()]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30)
        .map((s) => ({
          id: s.id,
          createdAt: s.createdAt,
          status: s.status,
          scope: s.scope,
          count: s.findings.length,
          mode: s.mode,
        }));
    },
    async cancel(id) {
      await ready;
      const scan = scans.get(id);
      if (!scan) return null;
      controllers.get(id)?.abort();
      return scan;
    },
    async settled(id) {
      await writes.get(id);
    },
  };
}
function securityRouter(service = createOfficeService()) {
  const router = express.Router();
  router.use((req, res, next) => {
    const local = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
    if (
      !local.has(req.socket.remoteAddress) ||
      !["localhost", "127.0.0.1", "[::1]", "::1"].includes(req.hostname)
    )
      return res
        .status(403)
        .json({ error: "Security Office is available on the local app only." });
    if (req.headers.origin) {
      try {
        if (
          !["localhost", "127.0.0.1", "[::1]"].includes(
            new URL(req.headers.origin).hostname,
          )
        )
          throw new Error();
      } catch {
        return res
          .status(403)
          .json({ error: "Cross-site security requests are not allowed." });
      }
    }
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  router.get("/agents", (_req, res) => res.json({ agents: AGENTS }));
  router.get("/skills", (_req, res) =>
    res.json({ skills: SKILLS, policy: "central-registry-read-only" }),
  );
  router.get("/tools", async (_req, res) =>
    res.json({ tools: await inspectTools(), policy: "no-host-execution" }),
  );
  router.get("/bughunter-capabilities", (_req, res) =>
    res.json({ capabilities: listCapabilities(), policy: "passive-enabled-active-gated" }),
  );
  router.get("/scans", async (_req, res) =>
    res.json({ scans: await service.list() }),
  );
  router.post("/scans", async (req, res) => {
    try {
      const scan = await service.create(req.body || {});
      res.status(202).json(scan);
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });
  router.get("/scans/:id", async (req, res) => {
    const scan = await service.get(req.params.id);
    if (!scan) return res.status(404).json({ error: "Mission not found." });
    res.json(scan);
  });
  router.post("/scans/:id/cancel", async (req, res) => {
    const scan = await service.cancel(req.params.id);
    if (!scan) return res.status(404).json({ error: "Mission not found." });
    res.json({ id: scan.id, status: scan.status });
  });
  return router;
}
module.exports = { createOfficeService, securityRouter, TERMINAL };
