import {
  DEFAULT_ACCOUNT_ID,
  normalizeAccountId,
  type OpenClawConfig,
  type SecretInput,
} from "openclaw/plugin-sdk/mattermost";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function omitLegacyMattermostChannelConfig(cfg: OpenClawConfig): OpenClawConfig {
  if (!isRecord(cfg.channels) || !Object.hasOwn(cfg.channels, "mattermost")) {
    return cfg;
  }
  const { mattermost: _ignored, ...remainingChannels } = cfg.channels;
  const { channels: _channels, ...rest } = cfg;
  return Object.keys(remainingChannels).length > 0
    ? { ...rest, channels: remainingChannels }
    : rest;
}

function normalizeMattermostSurfaceRoot(cfg: OpenClawConfig): UnknownRecord {
  const normalized = omitLegacyMattermostChannelConfig(cfg);
  const root = normalized.surfaces?.mattermost;
  return isRecord(root) ? root : {};
}

function normalizeMattermostAccounts(root: UnknownRecord): Record<string, UnknownRecord> {
  const accounts = root.accounts;
  if (!isRecord(accounts)) {
    return {};
  }
  const next: Record<string, UnknownRecord> = {};
  for (const [accountId, value] of Object.entries(accounts)) {
    if (isRecord(value)) {
      next[accountId] = value;
    }
  }
  return next;
}

function withUpdatedMattermostSurface(
  cfg: OpenClawConfig,
  update: (root: UnknownRecord) => UnknownRecord,
): OpenClawConfig {
  const normalized = omitLegacyMattermostChannelConfig(cfg);
  const nextMattermost = update(normalizeMattermostSurfaceRoot(cfg));
  const currentSurfaces = isRecord(normalized.surfaces) ? normalized.surfaces : {};
  return {
    ...normalized,
    surfaces: {
      ...currentSurfaces,
      mattermost: nextMattermost,
    },
  };
}

function withUpdatedMattermostAccounts(
  cfg: OpenClawConfig,
  update: (accounts: Record<string, UnknownRecord>) => Record<string, UnknownRecord>,
): OpenClawConfig {
  return withUpdatedMattermostSurface(cfg, (root) => {
    const nextAccounts = update(normalizeMattermostAccounts(root));
    return {
      ...root,
      accounts: nextAccounts,
    };
  });
}

function withUpdatedMattermostDefaults(
  cfg: OpenClawConfig,
  update: (defaults: UnknownRecord) => UnknownRecord,
): OpenClawConfig {
  return withUpdatedMattermostSurface(cfg, (root) => {
    const defaults = isRecord(root.defaults) ? root.defaults : {};
    return {
      ...root,
      defaults: update(defaults),
    };
  });
}

function patchMattermostAccount(
  cfg: OpenClawConfig,
  accountId: string,
  patch: UnknownRecord,
): OpenClawConfig {
  const normalizedAccountId = normalizeAccountId(accountId);
  return withUpdatedMattermostAccounts(cfg, (accounts) => ({
    ...accounts,
    [normalizedAccountId]: {
      ...(accounts[normalizedAccountId] ?? {}),
      ...patch,
    },
  }));
}

function disableAgentsBoundToMattermostAccount(
  cfg: OpenClawConfig,
  accountId: string,
): OpenClawConfig {
  const normalizedAccountId = normalizeAccountId(accountId);
  const members = cfg.agents?.members;
  if (!Array.isArray(members) || members.length === 0) {
    return cfg;
  }
  let changed = false;
  const nextMembers = members.map((agent) => {
    const surface = agent.surfaces?.mattermost;
    if (surface?.enabled !== true) {
      return agent;
    }
    const mappedAccountId = normalizeAccountId(surface.accountId ?? agent.id);
    if (mappedAccountId !== normalizedAccountId) {
      return agent;
    }
    changed = true;
    return {
      ...agent,
      surfaces: {
        ...(agent.surfaces ?? {}),
        mattermost: {
          ...(surface ?? {}),
          enabled: false,
        },
      },
    };
  });
  if (!changed) {
    return cfg;
  }
  return {
    ...cfg,
    agents: {
      ...(cfg.agents ?? {}),
      members: nextMembers,
    },
  };
}

export function applyMattermostSurfaceAccountName(params: {
  cfg: OpenClawConfig;
  accountId: string;
  name?: string;
}): OpenClawConfig {
  const trimmed = params.name?.trim();
  if (!trimmed) {
    return omitLegacyMattermostChannelConfig(params.cfg);
  }
  return patchMattermostAccount(params.cfg, params.accountId, { name: trimmed });
}

export function applyMattermostSurfaceAccountConfig(params: {
  cfg: OpenClawConfig;
  accountId: string;
  name?: string;
  botToken?: SecretInput | null;
  baseUrl?: string | null;
  useEnv?: boolean;
}): OpenClawConfig {
  const patch: UnknownRecord = {
    enabled: true,
  };
  const trimmedName = params.name?.trim();
  if (trimmedName) {
    patch.name = trimmedName;
  }
  if (!params.useEnv) {
    if (params.botToken) {
      patch.botToken = params.botToken;
    }
    const trimmedBaseUrl = params.baseUrl?.trim();
    if (trimmedBaseUrl) {
      patch.baseUrl = trimmedBaseUrl;
    }
  }
  return patchMattermostAccount(params.cfg, params.accountId, patch);
}

export function setMattermostSurfaceAccountEnabled(params: {
  cfg: OpenClawConfig;
  accountId: string;
  enabled: boolean;
}): OpenClawConfig {
  return patchMattermostAccount(params.cfg, params.accountId, {
    enabled: params.enabled,
  });
}

export function deleteMattermostSurfaceAccount(params: {
  cfg: OpenClawConfig;
  accountId: string;
}): OpenClawConfig {
  const normalizedAccountId = normalizeAccountId(params.accountId);
  const withoutAccount = withUpdatedMattermostAccounts(params.cfg, (accounts) => {
    const { [normalizedAccountId]: _ignored, ...rest } = accounts;
    return rest;
  });
  return disableAgentsBoundToMattermostAccount(withoutAccount, normalizedAccountId);
}

export function disableMattermostSurface(cfg: OpenClawConfig): OpenClawConfig {
  return withUpdatedMattermostDefaults(cfg, (defaults) => ({
    ...defaults,
    enabled: false,
  }));
}

export function enableMattermostSurfaceEnvAccount(params: {
  cfg: OpenClawConfig;
  accountId: string;
}): OpenClawConfig {
  return patchMattermostAccount(params.cfg, params.accountId, {
    enabled: true,
  });
}

export function resolveMattermostSetupInputAccountId(accountId: string): string {
  return normalizeAccountId(accountId || DEFAULT_ACCOUNT_ID);
}
