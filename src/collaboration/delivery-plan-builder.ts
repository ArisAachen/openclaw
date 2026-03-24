import type { ActionExecutionResult } from "./action-executor.js";
import type { CollaborationContext, SurfaceDeliveryPlan } from "./protocol.js";
import { parseSurfaceDeliveryPlan } from "./protocol.js";

export function buildSurfaceDeliveryPlan(params: {
  context: CollaborationContext;
  execution: ActionExecutionResult;
  text?: string;
}): SurfaceDeliveryPlan {
  if (!params.execution.shouldEmitReply) {
    return parseSurfaceDeliveryPlan({
      deliverAs: "no_output",
    });
  }

  const text = params.text?.trim();
  if (!text) {
    throw new Error("Surface delivery requires non-empty text when execution emits a reply.");
  }

  if (
    params.context.interactionKind === "slash_command" ||
    params.context.interactionKind === "interaction_callback"
  ) {
    return parseSurfaceDeliveryPlan({
      deliverAs: "interaction_response",
      visibleSpeaker: params.execution.visibleSpeaker,
      text,
    });
  }

  if (
    params.context.interactionKind === "group_message" &&
    params.execution.preferredDeliveryMode === "public_mention"
  ) {
    return parseSurfaceDeliveryPlan({
      deliverAs: "public_mention",
      visibleSpeaker: params.execution.visibleSpeaker,
      text,
      publicMentions: params.execution.publicMentionAgentIds,
    });
  }

  if (params.context.interactionKind === "thread_message") {
    return parseSurfaceDeliveryPlan({
      deliverAs: "thread_reply",
      visibleSpeaker: params.execution.visibleSpeaker,
      text,
      targetThreadId: params.context.threadId,
    });
  }

  if (params.context.interactionKind === "dm_message") {
    return parseSurfaceDeliveryPlan({
      deliverAs: "dm_reply",
      visibleSpeaker: params.execution.visibleSpeaker,
      text,
    });
  }

  return parseSurfaceDeliveryPlan({
    deliverAs: "channel_reply",
    visibleSpeaker: params.execution.visibleSpeaker,
    text,
  });
}
