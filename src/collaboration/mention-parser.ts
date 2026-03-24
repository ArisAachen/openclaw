import { normalizeAgentId } from "../routing/session-key.js";
import type { CollaborationIdentity } from "./identity-registry.js";

export type ParseCollaborationMentionsInput = {
  text: string;
  identities: CollaborationIdentity[];
  nativeMentionAgentIds?: string[];
};

export type ParsedCollaborationMentions = {
  explicitMentions: string[];
  semanticReferences: string[];
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAsciiWord(value: string): boolean {
  return /^[A-Za-z0-9_]+$/.test(value);
}

function matchesExplicitToken(text: string, token: string): boolean {
  const pattern = new RegExp(escapeRegex(token), "iu");
  return pattern.test(text);
}

function matchesSemanticToken(text: string, token: string): boolean {
  const escaped = escapeRegex(token);
  if (isAsciiWord(token)) {
    const pattern = new RegExp(`(?<![@\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu");
    return pattern.test(text);
  }
  const pattern = new RegExp(`(?<!@)${escaped}`, "iu");
  return pattern.test(text);
}

export function parseCollaborationMentions(
  input: ParseCollaborationMentionsInput,
): ParsedCollaborationMentions {
  const text = input.text ?? "";
  const nativeMentionIds = new Set(
    (input.nativeMentionAgentIds ?? []).map((agentId) => normalizeAgentId(agentId)),
  );
  const explicitMentions: string[] = [];
  const semanticReferences: string[] = [];
  const seenExplicit = new Set<string>();
  const seenSemantic = new Set<string>();

  for (const identity of input.identities) {
    const agentId = normalizeAgentId(identity.agentId);
    const explicitTokens = [identity.publicMention, ...identity.mentionAliases].filter(
      (value): value is string => Boolean(value?.trim()),
    );
    const semanticTokens = [identity.displayName, ...identity.semanticAliases].filter(
      (value): value is string => Boolean(value?.trim()),
    );

    const isExplicit =
      nativeMentionIds.has(agentId) ||
      explicitTokens.some((token) => matchesExplicitToken(text, token.trim()));
    if (isExplicit && !seenExplicit.has(agentId)) {
      seenExplicit.add(agentId);
      explicitMentions.push(agentId);
    }

    const isSemantic = semanticTokens.some((token) => matchesSemanticToken(text, token.trim()));
    if (isSemantic && !seenSemantic.has(agentId)) {
      seenSemantic.add(agentId);
      semanticReferences.push(agentId);
    }
  }

  return {
    explicitMentions,
    semanticReferences,
  };
}
