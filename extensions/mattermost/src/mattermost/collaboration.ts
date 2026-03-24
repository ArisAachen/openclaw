import type { OpenClawConfig } from "openclaw/plugin-sdk/mattermost";
import { buildCollaborationContext } from "../../../../src/collaboration/context-builder.js";
import {
  buildMattermostSurfaceInboundEvent,
  type MattermostConversationKind,
} from "../../../../src/collaboration/mattermost-inbound.js";
import type {
  CollaborationContext,
  CommandRef,
  SurfaceInboundEvent,
} from "../../../../src/collaboration/protocol.js";
import { listVisibleAgentIdsForRoute } from "../../../../src/routing/resolve-route.js";

export type MattermostCollaborationFields = {
  SurfaceInboundEvent: SurfaceInboundEvent;
  CollaborationContext: CollaborationContext;
};

export type BuildMattermostCollaborationFieldsInput = {
  cfg: OpenClawConfig;
  currentAgent: string;
  accountId: string;
  kind: MattermostConversationKind;
  senderId: string;
  senderDisplayName: string;
  text: string;
  parseText?: string;
  channelId: string;
  postId: string;
  teamId?: string | null;
  threadRootId?: string | null;
  entrypoint?: "message" | "interaction" | "slash_command";
  nativeMentionAgentIds?: string[];
  command?: CommandRef;
};

function uniqueAgentIds(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function buildMattermostCollaborationFields(
  input: BuildMattermostCollaborationFieldsInput,
): MattermostCollaborationFields {
  const inbound = buildMattermostSurfaceInboundEvent({
    accountId: input.accountId,
    kind: input.kind,
    senderId: input.senderId,
    senderDisplayName: input.senderDisplayName,
    text: input.text,
    channelId: input.channelId,
    postId: input.postId,
    teamId: input.teamId,
    threadRootId: input.threadRootId,
    entrypoint: input.entrypoint,
    command: input.command,
  });

  const visibleAgentIds = listVisibleAgentIdsForRoute({
    cfg: input.cfg,
    channel: "mattermost",
    accountId: input.accountId,
    entrypoint: input.entrypoint ?? "message",
    teamId: input.teamId,
    peer: {
      kind: input.kind,
      id: input.kind === "direct" ? input.senderId : input.channelId,
    },
  });
  const availableAgentIds = uniqueAgentIds([...visibleAgentIds, input.currentAgent]);
  const nativeMentionAgentIds = uniqueAgentIds(input.nativeMentionAgentIds ?? []);
  const context = buildCollaborationContext({
    cfg: input.cfg,
    inbound,
    parseText: input.parseText,
    currentAgent: input.currentAgent,
    availableAgentIds,
    nativeMentionAgentIds: nativeMentionAgentIds.length > 0 ? nativeMentionAgentIds : undefined,
  });

  return {
    SurfaceInboundEvent: inbound,
    CollaborationContext: context,
  };
}
