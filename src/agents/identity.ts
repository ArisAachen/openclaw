import type { OpenClawConfig, HumanDelayConfig, IdentityConfig } from "../config/config.js";
import { resolveMattermostSurfaceConfig } from "../surfaces/mattermost.js";
import { resolveAgentConfig } from "./agent-scope.js";

const DEFAULT_ACK_REACTION = "👀";

export function resolveAgentIdentity(
  cfg: OpenClawConfig,
  agentId: string,
): IdentityConfig | undefined {
  return resolveAgentConfig(cfg, agentId)?.identity;
}

export function resolveIdentityDisplayName(
  cfg: OpenClawConfig,
  agentId: string,
): string | undefined {
  const identity = resolveAgentIdentity(cfg, agentId);
  return identity?.displayName?.trim() || identity?.name?.trim() || undefined;
}

export function resolveIdentityLabel(cfg: OpenClawConfig, agentId: string): string | undefined {
  return resolveAgentIdentity(cfg, agentId)?.label?.trim() || undefined;
}

export function resolveIdentityPublicMention(
  cfg: OpenClawConfig,
  agentId: string,
): string | undefined {
  return resolveAgentIdentity(cfg, agentId)?.publicMention?.trim() || undefined;
}

export function resolveIdentityMentionAliases(cfg: OpenClawConfig, agentId: string): string[] {
  return (resolveAgentIdentity(cfg, agentId)?.mentionAliases ?? [])
    .map((value) => value.trim())
    .filter(Boolean);
}

export function resolveIdentitySemanticAliases(cfg: OpenClawConfig, agentId: string): string[] {
  return (resolveAgentIdentity(cfg, agentId)?.semanticAliases ?? [])
    .map((value) => value.trim())
    .filter(Boolean);
}

export function resolveAckReaction(
  cfg: OpenClawConfig,
  agentId: string,
  opts?: { channel?: string; accountId?: string },
): string {
  // L1: Channel account level
  if (opts?.channel && opts?.accountId) {
    const channelCfg = getChannelConfig(cfg, opts.channel);
    const accounts = channelCfg?.accounts as Record<string, Record<string, unknown>> | undefined;
    const accountReaction = accounts?.[opts.accountId]?.ackReaction as string | undefined;
    if (accountReaction !== undefined) {
      return accountReaction.trim();
    }
  }

  // L2: Channel level
  if (opts?.channel) {
    const channelCfg = getChannelConfig(cfg, opts.channel);
    const channelReaction = channelCfg?.ackReaction as string | undefined;
    if (channelReaction !== undefined) {
      return channelReaction.trim();
    }
  }

  // L3: Global messages level
  const configured = cfg.messages?.ackReaction;
  if (configured !== undefined) {
    return configured.trim();
  }

  // L4: Agent identity emoji fallback
  const emoji = resolveAgentIdentity(cfg, agentId)?.emoji?.trim();
  return emoji || DEFAULT_ACK_REACTION;
}

export function resolveIdentityNamePrefix(
  cfg: OpenClawConfig,
  agentId: string,
): string | undefined {
  const name = resolveIdentityDisplayName(cfg, agentId);
  if (!name) {
    return undefined;
  }
  return `[${name}]`;
}

/** Returns just the identity name (without brackets) for template context. */
export function resolveIdentityName(cfg: OpenClawConfig, agentId: string): string | undefined {
  return resolveIdentityDisplayName(cfg, agentId);
}

export function resolveMessagePrefix(
  cfg: OpenClawConfig,
  agentId: string,
  opts?: { configured?: string; hasAllowFrom?: boolean; fallback?: string },
): string {
  const configured = opts?.configured ?? cfg.messages?.messagePrefix;
  if (configured !== undefined) {
    return configured;
  }

  const hasAllowFrom = opts?.hasAllowFrom === true;
  if (hasAllowFrom) {
    return "";
  }

  return resolveIdentityNamePrefix(cfg, agentId) ?? opts?.fallback ?? "[openclaw]";
}

/** Helper to extract a channel config value by dynamic key. */
function getChannelConfig(
  cfg: OpenClawConfig,
  channel: string,
): Record<string, unknown> | undefined {
  const channels = cfg.channels as Record<string, unknown> | undefined;
  const value = channels?.[channel];
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function getSurfaceResponsePrefixConfig(params: {
  cfg: OpenClawConfig;
  channel?: string;
  accountId?: string;
}): { accountPrefix?: string; channelPrefix?: string } | null {
  if (params.channel !== "mattermost") {
    return null;
  }

  const surface = resolveMattermostSurfaceConfig(params.cfg);
  const accountPrefix =
    params.accountId && surface?.accounts?.[params.accountId]
      ? surface.accounts[params.accountId]?.responsePrefix
      : undefined;
  const channelPrefix = surface?.defaults?.responsePrefix;
  return {
    accountPrefix,
    channelPrefix,
  };
}

export function resolveResponsePrefix(
  cfg: OpenClawConfig,
  agentId: string,
  opts?: { channel?: string; accountId?: string },
): string | undefined {
  // L1: Channel account level
  if (opts?.channel && opts?.accountId) {
    const surfaceConfig = getSurfaceResponsePrefixConfig({
      cfg,
      channel: opts.channel,
      accountId: opts.accountId,
    });
    const channelCfg = surfaceConfig ? undefined : getChannelConfig(cfg, opts.channel);
    const accounts = channelCfg?.accounts as Record<string, Record<string, unknown>> | undefined;
    const accountPrefix =
      surfaceConfig?.accountPrefix ??
      (accounts?.[opts.accountId]?.responsePrefix as string | undefined);
    if (accountPrefix !== undefined) {
      if (accountPrefix === "auto") {
        return resolveIdentityNamePrefix(cfg, agentId);
      }
      return accountPrefix;
    }
  }

  // L2: Channel level
  if (opts?.channel) {
    const surfaceConfig = getSurfaceResponsePrefixConfig({
      cfg,
      channel: opts.channel,
      accountId: opts.accountId,
    });
    const channelCfg = surfaceConfig ? undefined : getChannelConfig(cfg, opts.channel);
    const channelPrefix =
      surfaceConfig?.channelPrefix ?? (channelCfg?.responsePrefix as string | undefined);
    if (channelPrefix !== undefined) {
      if (channelPrefix === "auto") {
        return resolveIdentityNamePrefix(cfg, agentId);
      }
      return channelPrefix;
    }
  }

  // L4: Global level
  const configured = cfg.messages?.responsePrefix;
  if (configured !== undefined) {
    if (configured === "auto") {
      return resolveIdentityNamePrefix(cfg, agentId);
    }
    return configured;
  }
  return undefined;
}

export function resolveEffectiveMessagesConfig(
  cfg: OpenClawConfig,
  agentId: string,
  opts?: {
    hasAllowFrom?: boolean;
    fallbackMessagePrefix?: string;
    channel?: string;
    accountId?: string;
  },
): { messagePrefix: string; responsePrefix?: string } {
  return {
    messagePrefix: resolveMessagePrefix(cfg, agentId, {
      hasAllowFrom: opts?.hasAllowFrom,
      fallback: opts?.fallbackMessagePrefix,
    }),
    responsePrefix: resolveResponsePrefix(cfg, agentId, {
      channel: opts?.channel,
      accountId: opts?.accountId,
    }),
  };
}

export function resolveHumanDelayConfig(
  cfg: OpenClawConfig,
  agentId: string,
): HumanDelayConfig | undefined {
  const defaults = cfg.agents?.defaults?.humanDelay;
  const overrides = resolveAgentConfig(cfg, agentId)?.humanDelay;
  if (!defaults && !overrides) {
    return undefined;
  }
  return {
    mode: overrides?.mode ?? defaults?.mode,
    minMs: overrides?.minMs ?? defaults?.minMs,
    maxMs: overrides?.maxMs ?? defaults?.maxMs,
  };
}
