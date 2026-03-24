import { normalizeChatChannelId } from "../../channels/registry.js";
import { executeActionPlan } from "../../collaboration/action-executor.js";
import {
  applyCollaborationDeliveryChannelData,
  type CollaborationDeliveryChannelData,
} from "../../collaboration/delivery-channel-data.js";
import { buildSurfaceDeliveryPlan } from "../../collaboration/delivery-plan-builder.js";
import {
  routeCollaboration,
  type CollaborationRoutingDecision,
} from "../../collaboration/router.js";
import type { OpenClawConfig } from "../../config/config.js";
import { resolveBoundAccountIdForAgent } from "../../routing/bindings.js";
import type { FinalizedMsgContext } from "../templating.js";
import type { ReplyPayload } from "../types.js";

export type CollaborationDispatchState = {
  routing: CollaborationRoutingDecision;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripCollaborationChannelData(payload: ReplyPayload): ReplyPayload {
  if (!isRecord(payload.channelData) || !("collaboration" in payload.channelData)) {
    return payload;
  }
  const { collaboration: _collaboration, ...rest } = payload.channelData;
  return {
    ...payload,
    channelData: Object.keys(rest).length > 0 ? rest : undefined,
  };
}

function extractActionPlan(payload: ReplyPayload): unknown {
  if (!isRecord(payload.channelData)) {
    return undefined;
  }
  const collaboration = payload.channelData.collaboration;
  if (!isRecord(collaboration)) {
    return undefined;
  }
  return collaboration.actionPlan;
}

function resolvePublicMentionTokens(
  ctx: FinalizedMsgContext,
  publicMentionAgentIds: string[],
): string[] {
  const mentionLookup = new Map(
    (ctx.CollaborationContext?.GroupAgentMentions ?? []).map((entry) => [
      entry.agentId,
      entry.publicMention,
    ]),
  );
  const seen = new Set<string>();
  const result: string[] = [];
  for (const agentId of publicMentionAgentIds) {
    const mention = mentionLookup.get(agentId)?.trim();
    if (!mention || seen.has(mention)) {
      continue;
    }
    seen.add(mention);
    result.push(mention);
  }
  return result;
}

function applyPublicMentions(text: string, mentions: string[]): string {
  if (mentions.length === 0) {
    return text;
  }
  const missingMentions = mentions.filter((mention) => !text.includes(mention));
  if (missingMentions.length === 0) {
    return text;
  }
  return `${missingMentions.join(" ")}\n${text}`.trim();
}

function resolveCollaborationDeliveryChannelDataForSpeaker(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  visibleSpeaker?: string;
}): CollaborationDeliveryChannelData | undefined {
  const visibleSpeaker = params.visibleSpeaker?.trim();
  if (!visibleSpeaker) {
    return undefined;
  }

  const rawChannelId = params.ctx.Surface ?? params.ctx.Provider ?? undefined;
  const channelId = normalizeChatChannelId(rawChannelId) ?? rawChannelId?.trim().toLowerCase();
  const speakerAccountId = channelId
    ? resolveBoundAccountIdForAgent(params.cfg, channelId, visibleSpeaker)
    : undefined;

  return {
    visibleSpeaker,
    speakerAccountId,
  };
}

export function resolveCollaborationDispatchState(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  hasActiveOwner?: boolean;
}): CollaborationDispatchState | undefined {
  const context = params.ctx.CollaborationContext;
  if (!context) {
    return undefined;
  }

  return {
    routing: routeCollaboration({
      cfg: params.cfg,
      context,
      hasActiveOwner: params.hasActiveOwner,
    }),
  };
}

export function applyCollaborationDeliveryToReplyPayload(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  payload: ReplyPayload;
  state: CollaborationDispatchState;
}): ReplyPayload | null {
  const strippedPayload = stripCollaborationChannelData(params.payload);
  const context = params.ctx.CollaborationContext;
  if (!context) {
    return strippedPayload;
  }

  const actionPlan = extractActionPlan(params.payload) ?? {
    type: "reply",
    owner: params.state.routing.owner,
  };
  const execution = executeActionPlan({
    cfg: params.cfg,
    context,
    plan: actionPlan,
  });
  if (!execution.shouldEmitReply) {
    return null;
  }

  const text = strippedPayload.text?.trim();
  if (!text) {
    return strippedPayload;
  }

  const delivery = buildSurfaceDeliveryPlan({
    context,
    execution,
    text,
  });
  if (delivery.deliverAs === "no_output") {
    return null;
  }

  if (delivery.deliverAs === "public_mention") {
    return applyCollaborationDeliveryChannelData(
      {
        ...strippedPayload,
        text: applyPublicMentions(
          delivery.text ?? text,
          resolvePublicMentionTokens(params.ctx, delivery.publicMentions ?? []),
        ),
      },
      resolveCollaborationDeliveryChannelDataForSpeaker({
        cfg: params.cfg,
        ctx: params.ctx,
        visibleSpeaker: delivery.visibleSpeaker,
      }),
    );
  }

  return applyCollaborationDeliveryChannelData(
    {
      ...strippedPayload,
      text: delivery.text ?? text,
    },
    resolveCollaborationDeliveryChannelDataForSpeaker({
      cfg: params.cfg,
      ctx: params.ctx,
      visibleSpeaker: delivery.visibleSpeaker,
    }),
  );
}
