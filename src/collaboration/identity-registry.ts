import { listAgentIds, resolveAgentConfig } from "../agents/agent-scope.js";
import type { OpenClawConfig } from "../config/config.js";
import { normalizeAgentId } from "../routing/session-key.js";

export type CollaborationIdentity = {
  agentId: string;
  displayName?: string;
  label?: string;
  publicMention?: string;
  mentionAliases: string[];
  semanticAliases: string[];
};

function trimString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function uniqueTrimmed(values: string[] | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values ?? []) {
    const trimmed = value.trim();
    if (!trimmed) {
      continue;
    }
    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(trimmed);
  }
  return result;
}

export function resolveCollaborationIdentity(
  cfg: OpenClawConfig,
  agentId: string,
): CollaborationIdentity {
  const normalizedAgentId = normalizeAgentId(agentId);
  const identity = resolveAgentConfig(cfg, normalizedAgentId)?.identity;

  return {
    agentId: normalizedAgentId,
    displayName: trimString(identity?.displayName) ?? trimString(identity?.name),
    label: trimString(identity?.label),
    publicMention: trimString(identity?.publicMention),
    mentionAliases: uniqueTrimmed(identity?.mentionAliases),
    semanticAliases: uniqueTrimmed(identity?.semanticAliases),
  };
}

export function listCollaborationIdentities(params: {
  cfg: OpenClawConfig;
  availableAgentIds?: string[];
}): CollaborationIdentity[] {
  const sourceIds =
    params.availableAgentIds && params.availableAgentIds.length > 0
      ? params.availableAgentIds
      : listAgentIds(params.cfg);

  const seen = new Set<string>();
  const result: CollaborationIdentity[] = [];
  for (const agentId of sourceIds) {
    const normalized = normalizeAgentId(agentId);
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(resolveCollaborationIdentity(params.cfg, normalized));
  }
  return result;
}
