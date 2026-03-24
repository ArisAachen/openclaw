import { loadConfig, type OpenClawConfig } from "../config/config.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { resolveUserPath } from "../utils.js";
import {
  resolveImplicitSingleAgentId,
  resolveAgentStateDir,
  resolveAgentWorkspaceDir,
  resolveEntrypointAgentId,
} from "./agent-scope.js";

export const CLI_ENTRYPOINT = "cli";

export function resolveEntrypointOrImplicitSingleAgentId(
  cfg: OpenClawConfig,
  entrypoint: string,
): string | undefined {
  const entrypointAgentId = resolveEntrypointAgentId(cfg, entrypoint);
  if (entrypointAgentId) {
    return entrypointAgentId;
  }
  const implicitAgentId = resolveImplicitSingleAgentId(cfg);
  return implicitAgentId ? normalizeAgentId(implicitAgentId) : undefined;
}

export function resolveConfiguredEntrypointAgentId(
  cfg: OpenClawConfig,
  entrypoint: string,
  opts?: { label?: string },
): string {
  const implicitAgentId = resolveEntrypointOrImplicitSingleAgentId(cfg, entrypoint);
  if (implicitAgentId) {
    return implicitAgentId;
  }
  const label = opts?.label?.trim() || entrypoint;
  throw new Error(
    `Missing entrypoints.${entrypoint}.agentId. Configure the ${label} entrypoint explicitly when multiple agents are configured.`,
  );
}

export function resolveCliAgentId(cfg: OpenClawConfig): string {
  return resolveConfiguredEntrypointAgentId(cfg, CLI_ENTRYPOINT, { label: "CLI" });
}

export function resolveCliAgentIdOrUndefined(cfg: OpenClawConfig): string | undefined {
  return resolveEntrypointOrImplicitSingleAgentId(cfg, CLI_ENTRYPOINT);
}

export function resolveCliWorkspaceDir(cfg: OpenClawConfig): string {
  return resolveAgentWorkspaceDir(cfg, resolveCliAgentId(cfg));
}

export function resolveOpenClawAgentDir(params?: {
  cfg?: OpenClawConfig;
  agentId?: string;
}): string {
  const cfg = params?.cfg ?? loadConfig();
  const explicitAgentId = params?.agentId?.trim();
  const agentId = explicitAgentId ? normalizeAgentId(explicitAgentId) : resolveCliAgentId(cfg);
  return resolveUserPath(resolveAgentStateDir(cfg, agentId));
}
