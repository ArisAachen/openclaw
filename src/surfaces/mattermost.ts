import type { OpenClawConfig } from "../config/config.js";
import type { AgentRouteBinding } from "../config/types.agents.js";
import type {
  AgentMattermostSurfaceConfig,
  MattermostSurfaceAccountConfig,
  MattermostSurfaceConfig,
  MattermostSurfaceDefaultsConfig,
} from "../config/types.surfaces.js";
import {
  DEFAULT_ACCOUNT_ID,
  normalizeAccountId,
  normalizeAgentId,
  normalizeOptionalAccountId,
} from "../routing/session-key.js";

type LegacyMattermostRoot = MattermostSurfaceDefaultsConfig & {
  accounts?: Record<string, MattermostSurfaceAccountConfig>;
  defaultAccount?: string;
};

type EffectiveMattermostSurfaceConfig = MattermostSurfaceConfig & {
  legacyDefaultAccount?: string;
};

function listAgentEntries(cfg: OpenClawConfig) {
  return Array.isArray(cfg.agents?.members) ? cfg.agents.members : [];
}

function resolveAgentMattermostSurface(
  cfg: OpenClawConfig,
  agentId: string,
): AgentMattermostSurfaceConfig | undefined {
  const normalizedAgentId = normalizeAgentId(agentId);
  const entry = listAgentEntries(cfg).find(
    (agent) => normalizeAgentId(agent.id) === normalizedAgentId,
  );
  return entry?.surfaces?.mattermost;
}

function resolveLegacyMattermostRoot(
  cfg: OpenClawConfig,
): EffectiveMattermostSurfaceConfig | undefined {
  const raw = cfg.channels?.mattermost as LegacyMattermostRoot | undefined;
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const { accounts, defaultAccount, ...defaults } = raw;
  return {
    defaults,
    accounts,
    legacyDefaultAccount: normalizeOptionalAccountId(defaultAccount),
  };
}

export function resolveMattermostSurfaceConfig(
  cfg: OpenClawConfig,
): EffectiveMattermostSurfaceConfig | undefined {
  const configured = cfg.surfaces?.mattermost;
  if (configured && typeof configured === "object") {
    return configured;
  }
  return resolveLegacyMattermostRoot(cfg);
}

export function resolveMattermostRuntimeConfigRoot(
  cfg: OpenClawConfig,
): LegacyMattermostRoot | undefined {
  const effective = resolveMattermostSurfaceConfig(cfg);
  if (!effective) {
    return undefined;
  }
  return {
    ...effective.defaults,
    ...(effective.legacyDefaultAccount ? { defaultAccount: effective.legacyDefaultAccount } : {}),
    ...(effective.accounts ? { accounts: effective.accounts } : {}),
  };
}

export function hasMattermostSurfaceConfig(cfg: OpenClawConfig): boolean {
  return Boolean(resolveMattermostSurfaceConfig(cfg));
}

export function listConfiguredMattermostSurfaceAccountIds(cfg: OpenClawConfig): string[] {
  const accounts = resolveMattermostSurfaceConfig(cfg)?.accounts;
  if (!accounts || typeof accounts !== "object") {
    return [];
  }
  const ids = Object.keys(accounts)
    .map((id) => normalizeOptionalAccountId(id))
    .filter((id): id is string => Boolean(id));
  return [...new Set(ids)].toSorted((a, b) => a.localeCompare(b));
}

export function listMattermostSurfaceAccountIds(cfg: OpenClawConfig): string[] {
  const ids = listConfiguredMattermostSurfaceAccountIds(cfg);
  if (ids.length > 0) {
    return ids;
  }
  return [DEFAULT_ACCOUNT_ID];
}

export function hasMattermostSurfaceAccount(cfg: OpenClawConfig, accountId: string): boolean {
  const normalized = normalizeOptionalAccountId(accountId);
  if (!normalized) {
    return false;
  }
  return listConfiguredMattermostSurfaceAccountIds(cfg).includes(normalized);
}

export function resolveDefaultMattermostSurfaceAccountId(cfg: OpenClawConfig): string {
  const effective = resolveMattermostSurfaceConfig(cfg);
  const configuredIds = listConfiguredMattermostSurfaceAccountIds(cfg);
  if (configuredIds.length === 0) {
    return DEFAULT_ACCOUNT_ID;
  }
  const preferred = normalizeOptionalAccountId(effective?.legacyDefaultAccount);
  if (preferred && configuredIds.includes(preferred)) {
    return preferred;
  }
  if (configuredIds.includes(DEFAULT_ACCOUNT_ID)) {
    return DEFAULT_ACCOUNT_ID;
  }
  return configuredIds[0] ?? DEFAULT_ACCOUNT_ID;
}

export function resolveMattermostSurfaceAccountConfig(
  cfg: OpenClawConfig,
  accountId: string,
): MattermostSurfaceAccountConfig | undefined {
  const accounts = resolveMattermostSurfaceConfig(cfg)?.accounts;
  if (!accounts || typeof accounts !== "object") {
    return undefined;
  }
  const normalizedAccountId = normalizeAccountId(accountId);
  for (const [configuredAccountId, value] of Object.entries(accounts)) {
    if (normalizeOptionalAccountId(configuredAccountId) === normalizedAccountId) {
      return value;
    }
  }
  return undefined;
}

function mergeOptionalObjects<T extends object>(
  base: T | undefined,
  override: T | undefined,
): T | undefined {
  if (!base && !override) {
    return undefined;
  }
  return {
    ...base,
    ...override,
  } as T;
}

export function resolveMergedMattermostSurfaceAccountConfig(
  cfg: OpenClawConfig,
  accountId: string,
): MattermostSurfaceAccountConfig {
  const defaults = resolveMattermostSurfaceConfig(cfg)?.defaults ?? {};
  const account = resolveMattermostSurfaceAccountConfig(cfg, accountId) ?? {};
  const merged = {
    ...defaults,
    ...account,
  };

  const actions = mergeOptionalObjects(defaults.actions, account.actions);
  if (actions) {
    merged.actions = actions;
  }

  const commands = mergeOptionalObjects(defaults.commands, account.commands);
  if (commands) {
    merged.commands = commands;
  }

  const interactions = mergeOptionalObjects(defaults.interactions, account.interactions);
  if (interactions) {
    merged.interactions = interactions;
  }

  return merged;
}

export function resolveMattermostAgentSurfaceAccountId(
  cfg: OpenClawConfig,
  agentId: string,
): string | null {
  const surface = resolveAgentMattermostSurface(cfg, agentId);
  if (surface?.enabled !== true) {
    return null;
  }
  const explicitAccountId = normalizeOptionalAccountId(surface.accountId);
  return explicitAccountId ?? normalizeAgentId(agentId);
}

export function resolveMattermostAgentConfiguredAccountId(
  cfg: OpenClawConfig,
  agentId: string,
): string | null {
  const accountId = resolveMattermostAgentSurfaceAccountId(cfg, agentId);
  if (!accountId) {
    return null;
  }
  if (!hasMattermostSurfaceAccount(cfg, accountId)) {
    return null;
  }
  return accountId;
}

function hasExplicitMattermostBindingForAgent(
  explicitBindings: AgentRouteBinding[],
  agentId: string,
): boolean {
  const normalizedAgentId = normalizeAgentId(agentId);
  return explicitBindings.some((binding) => {
    if (normalizeAgentId(binding.agentId) !== normalizedAgentId) {
      return false;
    }
    return binding.match.channel.trim().toLowerCase() === "mattermost";
  });
}

export function buildDerivedMattermostRouteBindings(
  cfg: OpenClawConfig,
  explicitBindings: AgentRouteBinding[],
): AgentRouteBinding[] {
  const derived: AgentRouteBinding[] = [];
  for (const agent of listAgentEntries(cfg)) {
    const agentId = normalizeAgentId(agent.id);
    if (!agentId || hasExplicitMattermostBindingForAgent(explicitBindings, agentId)) {
      continue;
    }
    const accountId = resolveMattermostAgentConfiguredAccountId(cfg, agentId);
    if (!accountId) {
      continue;
    }
    derived.push({
      agentId,
      comment: "derived from agents.members[].surfaces.mattermost",
      match: {
        channel: "mattermost",
        accountId,
      },
    });
  }
  return derived;
}
