import {
  parseSurfaceInboundEvent,
  type AttachmentRef,
  type CommandRef,
  type SurfaceInboundEvent,
} from "./protocol.js";

export type MattermostConversationKind = "direct" | "group" | "channel";

export type BuildMattermostSurfaceInboundEventInput = {
  accountId: string;
  kind: MattermostConversationKind;
  senderId: string;
  senderDisplayName: string;
  text: string;
  channelId: string;
  postId: string;
  teamId?: string | null;
  threadRootId?: string | null;
  entrypoint?: "message" | "interaction" | "slash_command";
  attachments?: AttachmentRef[];
  command?: CommandRef;
};

function trimOrUndefined(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function buildMattermostSurfaceSessionId(params: {
  kind: MattermostConversationKind;
  senderId: string;
  channelId: string;
  teamId?: string | null;
  threadRootId?: string | null;
}): string {
  const threadRootId = trimOrUndefined(params.threadRootId);
  if (params.kind === "direct") {
    return `mattermost:direct:${params.senderId}`;
  }

  const teamId = trimOrUndefined(params.teamId) ?? "none";
  const base = `mattermost:team:${teamId}:${params.kind}:${params.channelId}`;
  return threadRootId ? `${base}:thread:${threadRootId}` : base;
}

export function resolveMattermostInteractionKind(params: {
  kind: MattermostConversationKind;
  entrypoint?: "message" | "interaction" | "slash_command";
  threadRootId?: string | null;
}): SurfaceInboundEvent["interactionKind"] {
  if (params.entrypoint === "slash_command") {
    return "slash_command";
  }
  if (params.entrypoint === "interaction") {
    return "interaction_callback";
  }
  if (params.kind === "direct") {
    return "dm_message";
  }
  if (trimOrUndefined(params.threadRootId)) {
    return "thread_message";
  }
  return "group_message";
}

export function buildMattermostSurfaceInboundEvent(
  input: BuildMattermostSurfaceInboundEventInput,
): SurfaceInboundEvent {
  const threadRootId = trimOrUndefined(input.threadRootId) ?? null;
  const entrypoint = input.entrypoint ?? "message";

  return parseSurfaceInboundEvent({
    surface: "mattermost",
    entrypoint,
    accountId: input.accountId,
    sessionId: buildMattermostSurfaceSessionId({
      kind: input.kind,
      senderId: input.senderId,
      channelId: input.channelId,
      teamId: input.teamId,
      threadRootId,
    }),
    threadId: threadRootId,
    interactionKind: resolveMattermostInteractionKind({
      kind: input.kind,
      entrypoint,
      threadRootId,
    }),
    sender: {
      id: input.senderId,
      displayName: input.senderDisplayName,
    },
    message: {
      text: input.text,
      attachments: input.attachments,
      command: input.command,
    },
  });
}
