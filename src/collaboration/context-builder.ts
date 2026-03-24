import type { OpenClawConfig } from "../config/config.js";
import { listCollaborationIdentities } from "./identity-registry.js";
import { parseCollaborationMentions } from "./mention-parser.js";
import {
  CollaborationContextSchema,
  type CollaborationContext,
  type GroupEntityRef,
} from "./protocol.js";
import type { SurfaceInboundEvent } from "./protocol.js";

export type BuildCollaborationContextInput = {
  cfg: OpenClawConfig;
  inbound: SurfaceInboundEvent;
  parseText?: string;
  currentAgent: string;
  availableAgentIds: string[];
  nativeMentionAgentIds?: string[];
  groupMembers?: GroupEntityRef[];
  groupRecentSpeakers?: GroupEntityRef[];
};

export function buildCollaborationContext(
  input: BuildCollaborationContextInput,
): CollaborationContext {
  const identities = listCollaborationIdentities({
    cfg: input.cfg,
    availableAgentIds: input.availableAgentIds,
  });
  const parsed = parseCollaborationMentions({
    text: input.parseText ?? input.inbound.message.text,
    identities,
    nativeMentionAgentIds: input.nativeMentionAgentIds,
  });

  return CollaborationContextSchema.parse({
    surface: input.inbound.surface,
    entrypoint: input.inbound.entrypoint,
    sessionId: input.inbound.sessionId,
    threadId: input.inbound.threadId,
    interactionKind: input.inbound.interactionKind,
    currentAgent: input.currentAgent,
    availableAgents: input.availableAgentIds,
    explicitMentions: parsed.explicitMentions,
    semanticReferences: parsed.semanticReferences,
    GroupMembers: input.groupMembers,
    GroupAgentMentions: identities
      .filter((identity) => Boolean(identity.publicMention))
      .map((identity) => ({
        agentId: identity.agentId,
        publicMention: identity.publicMention!,
        displayName: identity.displayName,
      })),
    GroupRecentSpeakers: input.groupRecentSpeakers,
  });
}
