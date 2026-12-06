# Agent registry

`server/security-agents.json` contains the visual and conversational identity used by the office. `server/security-agent-registry.json` contains the stable capability contract: canonical codename, input/output schemas, allowed tools and animation states. Legacy IDs are intentionally stable for stored mission history; canonical aliases follow the requested HQ roster (GHOST, VIPER, PHANTOM, LOCK, NEXUS, CIPHER, SENTINEL, BUGSY, FLASH, ORACLE and PATCH).

`server/security-skill-registry.json` is the central permission-aware capability catalog exposed read-only at `/api/security/skills`. Passive capabilities are enabled; active checks and laboratory reproduction are explicitly disabled until a separately provisioned worker, target allowlist and authorization record exist. Agents cannot mutate this registry or grant themselves permissions.

No registry entry grants shell access, credential access, arbitrary outbound requests or authority to expand mission scope. Tool permissions are descriptive policy inputs for future adapters and are enforced today by the collector paths available to each specialist.
