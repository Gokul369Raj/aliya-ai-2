const CAPABILITIES = require("./bughunter-capabilities.json");
function listCapabilities() {
  return CAPABILITIES.map((capability) => ({
    ...capability,
    status: capability.enabled ? "enabled" : "worker-gated",
  }));
}
function canRun(id, context = {}) {
  const capability = CAPABILITIES.find((entry) => entry.id === id);
  if (!capability) return { allowed: false, reason: "Unknown BugHunter capability." };
  if (capability.enabled && capability.mode !== "active" && capability.mode !== "laboratory") return { allowed: true };
  if (!context.workerId || !context.authorizationId || !context.targetAllowlisted)
    return { allowed: false, reason: capability.requires || "isolated worker and explicit authorization required" };
  return { allowed: false, reason: "Capability remains disabled until a reviewed worker policy enables it." };
}
module.exports = { CAPABILITIES, listCapabilities, canRun };
