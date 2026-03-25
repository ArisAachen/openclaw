import fs from "node:fs";
import path from "node:path";
import { listAgentIds, resolveAgentConfig, resolveAgentDir } from "../agents/agent-scope.js";
import { resolveAuthStorePath } from "../agents/auth-profiles/paths.js";
import type { OpenClawConfig } from "../config/config.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { resolveUserPath } from "../utils.js";

export function resolveAuthProfileStorePathForConfigAgent(params: {
  config: OpenClawConfig;
  stateDir: string;
  agentId: string;
}): string {
  const normalizedAgentId = normalizeAgentId(params.agentId);
  const hasExplicitState =
    typeof resolveAgentConfig(params.config, normalizedAgentId)?.state === "string" ||
    typeof params.config.agents?.defaults?.state === "string";
  if (hasExplicitState) {
    return resolveUserPath(resolveAuthStorePath(resolveAgentDir(params.config, normalizedAgentId)));
  }
  return path.join(
    resolveUserPath(params.stateDir),
    "agents",
    "state",
    normalizedAgentId,
    "auth-profiles.json",
  );
}

export function listAuthProfileStorePaths(config: OpenClawConfig, stateDir: string): string[] {
  const paths = new Set<string>();
  const agentsRoot = path.join(resolveUserPath(stateDir), "agents", "state");
  if (fs.existsSync(agentsRoot)) {
    for (const entry of fs.readdirSync(agentsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      paths.add(path.join(agentsRoot, entry.name, "auth-profiles.json"));
    }
  }

  for (const agentId of listAgentIds(config)) {
    paths.add(
      resolveAuthProfileStorePathForConfigAgent({
        config,
        stateDir,
        agentId,
      }),
    );
  }

  return [...paths];
}

export function collectAuthStorePaths(config: OpenClawConfig, stateDir: string): string[] {
  return listAuthProfileStorePaths(config, stateDir);
}
