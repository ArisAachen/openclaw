import {
  resolveEntrypointAgentId,
  resolveImplicitSingleAgentId,
  requireEntrypointAgentId,
} from "../../agents/agent-scope.js";
import {
  buildAgentMainSessionKey,
  normalizeAgentId,
  normalizeMainKey,
  resolveAgentIdFromSessionKey,
} from "../../routing/session-key.js";
import { loadConfig, type OpenClawConfig } from "../config.js";
import type { SessionScope } from "./types.js";

function resolveMainSessionAgentId(cfg?: {
  agents?: OpenClawConfig["agents"];
  entrypoints?: OpenClawConfig["entrypoints"];
}): string {
  const resolvedCfg = (cfg ?? {}) as OpenClawConfig;
  const implicitAgentId = resolveImplicitSingleAgentId(resolvedCfg);
  if (implicitAgentId) {
    return normalizeAgentId(implicitAgentId);
  }

  const entrypointAgentIds = new Set<string>();
  for (const entrypoint of Object.keys(resolvedCfg.entrypoints ?? {})) {
    const agentId = resolveEntrypointAgentId(resolvedCfg, entrypoint);
    if (agentId) {
      entrypointAgentIds.add(normalizeAgentId(agentId));
    }
  }
  if (entrypointAgentIds.size === 1) {
    const [resolvedAgentId] = entrypointAgentIds;
    if (resolvedAgentId) {
      return resolvedAgentId;
    }
  }

  throw new Error(
    "Cannot resolve main session agentId. Configure exactly one agents.members entry or make all configured entrypoints target the same agent.",
  );
}

export function resolveMainSessionKey(cfg?: {
  session?: { scope?: SessionScope; mainKey?: string };
  agents?: OpenClawConfig["agents"];
  entrypoints?: OpenClawConfig["entrypoints"];
}): string {
  if (cfg?.session?.scope === "global") {
    return "global";
  }
  const agentId = resolveMainSessionAgentId(cfg);
  const mainKey = normalizeMainKey(cfg?.session?.mainKey);
  return buildAgentMainSessionKey({ agentId, mainKey });
}

export function resolveMainSessionKeyFromConfig(): string {
  return resolveMainSessionKey(loadConfig());
}

export function resolveEntrypointMainSessionKey(params: {
  cfg: OpenClawConfig;
  entrypoint: string;
}): string {
  if (params.cfg.session?.scope === "global") {
    return "global";
  }
  const agentId = requireEntrypointAgentId(params.cfg, params.entrypoint);
  return resolveAgentMainSessionKey({ cfg: params.cfg, agentId });
}

export function resolveEntrypointMainSessionKeyFromConfig(entrypoint: string): string {
  return resolveEntrypointMainSessionKey({ cfg: loadConfig(), entrypoint });
}

export { resolveAgentIdFromSessionKey };

export function resolveAgentMainSessionKey(params: {
  cfg?: { session?: { mainKey?: string } };
  agentId: string;
}): string {
  const mainKey = normalizeMainKey(params.cfg?.session?.mainKey);
  return buildAgentMainSessionKey({ agentId: params.agentId, mainKey });
}

export function resolveExplicitAgentSessionKey(params: {
  cfg?: { session?: { scope?: SessionScope; mainKey?: string } };
  agentId?: string | null;
}): string | undefined {
  const agentId = params.agentId?.trim();
  if (!agentId) {
    return undefined;
  }
  return resolveAgentMainSessionKey({ cfg: params.cfg, agentId });
}

export function canonicalizeMainSessionAlias(params: {
  cfg?: { session?: { scope?: SessionScope; mainKey?: string } };
  agentId: string;
  sessionKey: string;
}): string {
  const raw = params.sessionKey.trim();
  if (!raw) {
    return raw;
  }

  const agentId = normalizeAgentId(params.agentId);
  const mainKey = normalizeMainKey(params.cfg?.session?.mainKey);
  const agentMainSessionKey = buildAgentMainSessionKey({ agentId, mainKey });
  const agentMainAliasKey = buildAgentMainSessionKey({
    agentId,
    mainKey: "main",
  });

  const isMainAlias =
    raw === "main" || raw === mainKey || raw === agentMainSessionKey || raw === agentMainAliasKey;

  if (params.cfg?.session?.scope === "global" && isMainAlias) {
    return "global";
  }
  if (isMainAlias) {
    return agentMainSessionKey;
  }
  return raw;
}
