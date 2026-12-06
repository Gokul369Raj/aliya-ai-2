const http = require("node:http");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const tools = require("../server/security-tool-registry.json");

const PORT = Number(process.env.WORKER_PORT || 8787);
const TOKEN = process.env.WORKER_TOKEN || "";
const AUTHORIZATION_ID = process.env.WORKER_AUTHORIZATION_ID || "";
const ENABLED = new Set((process.env.WORKER_ENABLED_TOOLS || "").split(",").map((x) => x.trim()).filter(Boolean));
const MAX_MS = Math.min(Number(process.env.WORKER_MAX_RUNTIME_MS || 120000), 600000);
const WORKSPACE = path.resolve(process.env.WORKER_WORKSPACE || "/workspace");
let stopped = false;
const jobs = new Map();

function json(res, code, body) {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
function authorized(req) {
  return TOKEN && req.headers.authorization === `Bearer ${TOKEN}`;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; if (data.length > 32768) reject(new Error("request too large")); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { reject(new Error("invalid JSON")); } });
    req.on("error", reject);
  });
}
function safeWorkspace(value) {
  const candidate = path.resolve(WORKSPACE, value || ".");
  return candidate === WORKSPACE || candidate.startsWith(`${WORKSPACE}${path.sep}`);
}
function execute(job) {
  const tool = tools.find((entry) => entry.id === job.toolId);
  if (!tool || !ENABLED.has(tool.id) || tool.enabled) throw new Error("Tool is not enabled by the worker policy.");
  if (stopped) throw new Error("Emergency stop is active.");
  if (job.authorizationId !== AUTHORIZATION_ID || !AUTHORIZATION_ID) throw new Error("Authorization does not match the worker policy.");
  if (!safeWorkspace(job.workspace)) throw new Error("Workspace escapes the read-only checkout mount.");
  const cwd = path.resolve(WORKSPACE, job.workspace || ".");
  const args = tool.arguments.map((arg) => arg.replaceAll("<checkout>", cwd).replaceAll("<fixture>", cwd).replaceAll("<allowlisted-target>", ""));
  const child = spawn(tool.command, args, { cwd, shell: false, detached: true, env: { PATH: process.env.PATH, HOME: "/tmp", ...job.env }, stdio: ["ignore", "pipe", "pipe"] });
  const output = { stdout: "", stderr: "" };
  const id = crypto.randomUUID();
  jobs.set(id, child);
  child.stdout.on("data", (chunk) => { output.stdout = (output.stdout + chunk).slice(-200000); });
  child.stderr.on("data", (chunk) => { output.stderr = (output.stderr + chunk).slice(-200000); });
  return new Promise((resolve) => {
    const timer = setTimeout(() => { try { process.kill(-child.pid, "SIGKILL"); } catch {} }, Math.min(job.timeoutMs || MAX_MS, MAX_MS));
    child.on("close", (code, signal) => { clearTimeout(timer); jobs.delete(id); resolve({ id, code, signal, ...output }); });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.url === "/health" && req.method === "GET") return json(res, 200, { ok: true, stopped, tools: [...ENABLED] });
  if (!authorized(req)) return json(res, 401, { error: "worker authorization required" });
  if (req.url === "/v1/emergency-stop" && req.method === "POST") { stopped = true; for (const child of jobs.values()) { try { process.kill(-child.pid, "SIGKILL"); } catch {} } return json(res, 200, { stopped: true }); }
  if (req.url === "/v1/emergency-resume" && req.method === "POST") { stopped = false; return json(res, 200, { stopped: false }); }
  if (req.url === "/v1/jobs" && req.method === "POST") {
    try { const body = await readBody(req); const result = await execute(body); return json(res, 200, { status: "completed", result }); }
    catch (error) { return json(res, 400, { status: "rejected", error: error.message }); }
  }
  return json(res, 404, { error: "not found" });
});
server.listen(PORT, "0.0.0.0", () => console.log(`Aliya worker listening on ${PORT}`));
