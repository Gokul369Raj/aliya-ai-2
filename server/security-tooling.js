const { execFile } = require("child_process");
const { promisify } = require("util");
const TOOLS = require("./security-tool-registry.json");
const execFileAsync = promisify(execFile);

async function inspectTools() {
  return Promise.all(TOOLS.map(async (tool) => {
    try {
      const { stdout } = await execFileAsync("sh", ["-lc", `command -v ${tool.command}`], { timeout: 1500 });
      return { ...tool, installed: Boolean(stdout.trim()), available: false, status: "worker-not-configured" };
    } catch {
      return { ...tool, installed: false, available: false, status: "not-installed" };
    }
  }));
}

function executionPolicy(toolId, request = {}) {
  const tool = TOOLS.find((entry) => entry.id === toolId);
  if (!tool) return { allowed: false, reason: "Unknown security tool." };
  if (!request.workerId || request.authorizationId !== request.expectedAuthorizationId)
    return { allowed: false, reason: "A registered isolated worker and matching authorization are required." };
  if (!request.targetAllowlisted && tool.mode !== "repository")
    return { allowed: false, reason: "The target is not on the explicit allowlist." };
  return { allowed: false, reason: "Execution adapter is reserved until the isolated worker service is provisioned." };
}

module.exports = { TOOLS, inspectTools, executionPolicy };
