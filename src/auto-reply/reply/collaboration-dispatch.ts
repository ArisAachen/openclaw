import { resolveSessionAgentId } from "../../agents/agent-scope.js";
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
import {
  resolveStorePath,
  updateSessionStoreEntry,
  type SessionEntry,
} from "../../config/sessions.js";
import { resolveBoundAccountIdForAgent } from "../../routing/bindings.js";
import { normalizeAgentId, parseAgentSessionKey } from "../../routing/session-key.js";
import type { FinalizedMsgContext } from "../templating.js";
import type { ReplyPayload } from "../types.js";
import { finalizeInboundContext } from "./inbound-context.js";

export type CollaborationDispatchState = {
  routing: CollaborationRoutingDecision;
};

export type CollaborationRouteSessionState = {
  routeSessionKey?: string;
  routeStorePath?: string;
  routeSessionEntry?: SessionEntry;
  routeAgentId?: string;
  activeOwnerAgentId?: string;
  effectiveSessionKey?: string;
};

export type CollaborationAgentInvoker = (
  ctx: FinalizedMsgContext,
) => Promise<ReplyPayload | ReplyPayload[] | undefined>;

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

function resolvePayloadHasContent(payload: ReplyPayload | undefined): boolean {
  if (!payload) {
    return false;
  }
  if (payload.text?.trim()) {
    return true;
  }
  return Boolean(payload.mediaUrl) || (payload.mediaUrls?.length ?? 0) > 0;
}

function pickFinalReplyPayload(
  reply: ReplyPayload | ReplyPayload[] | undefined,
): ReplyPayload | undefined {
  if (!reply) {
    return undefined;
  }
  const candidates = Array.isArray(reply) ? reply : [reply];
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = stripCollaborationChannelData(candidates[index]);
    if (resolvePayloadHasContent(candidate)) {
      return candidate;
    }
  }
  return candidates.length > 0 ? stripCollaborationChannelData(candidates.at(-1)!) : undefined;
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

function replaceSessionKeyAgent(
  sessionKey: string | undefined,
  agentId: string,
): string | undefined {
  const trimmed = sessionKey?.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = parseAgentSessionKey(trimmed);
  if (!parsed) {
    return trimmed;
  }
  return `agent:${normalizeAgentId(agentId)}:${parsed.rest}`;
}

function deriveNestedMessageId(params: {
  ctx: FinalizedMsgContext;
  purpose: string;
  agentId: string;
}): string | undefined {
  const baseId =
    params.ctx.MessageSidFull ??
    params.ctx.MessageSid ??
    params.ctx.MessageSidFirst ??
    params.ctx.MessageSidLast;
  const suffix = `${params.purpose}:${params.agentId}`;
  return baseId ? `${baseId}:${suffix}` : suffix;
}

function resolveOriginalUserMessage(ctx: FinalizedMsgContext): string | undefined {
  return (
    ctx.BodyForAgent?.trim() ||
    ctx.CommandBody?.trim() ||
    ctx.RawBody?.trim() ||
    ctx.Body?.trim() ||
    undefined
  );
}

function buildPromptSections(sections: Array<[string, string | undefined]>): string {
  return sections
    .flatMap(([title, body]) => {
      const trimmed = body?.trim();
      return trimmed ? [`${title}:\n${trimmed}`] : [];
    })
    .join("\n\n");
}

function buildTargetAgentPrompt(params: {
  ctx: FinalizedMsgContext;
  execution: ReturnType<typeof executeActionPlan>;
  ownerText?: string;
}): string {
  const modeIntro =
    params.execution.type === "handoff"
      ? "You are taking over the user-facing conversation for subsequent turns."
      : "You are responding as an internal collaborator for the current owner.";
  return [
    "[Internal collaboration task]",
    `Current owner agent: ${params.execution.owner}`,
    `Target agent: ${params.execution.targetAgentId ?? "unknown"}`,
    modeIntro,
    buildPromptSections([
      ["Original external user message", resolveOriginalUserMessage(params.ctx)],
      [
        params.execution.type === "handoff"
          ? "Handoff note from previous owner"
          : "Request from current owner",
        params.ownerText,
      ],
    ]),
    "Respond only with the assistant reply for this task.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildOwnerSummaryPrompt(params: {
  ctx: FinalizedMsgContext;
  execution: ReturnType<typeof executeActionPlan>;
  ownerText?: string;
  targetText?: string;
}): string {
  return [
    "[Internal collaboration summary]",
    `Current owner agent: ${params.execution.owner}`,
    `Collaborator agent: ${params.execution.targetAgentId ?? "unknown"}`,
    buildPromptSections([
      ["Original external user message", resolveOriginalUserMessage(params.ctx)],
      ["Your request to the collaborator", params.ownerText],
      ["Collaborator result", params.targetText],
    ]),
    "Write the final user-facing reply as the current owner. Do not mention internal collaboration unless necessary.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function cloneNestedCollaborationContext(params: {
  ctx: FinalizedMsgContext;
  currentAgent: string;
}) {
  const currentAgent = params.currentAgent.trim();
  const context = params.ctx.CollaborationContext;
  if (!context || !currentAgent) {
    return context;
  }
  return {
    ...context,
    currentAgent,
    explicitMentions: [currentAgent],
    semanticReferences: [],
  };
}

function buildNestedAgentContext(params: {
  ctx: FinalizedMsgContext;
  routeSessionKey?: string;
  targetAgentId: string;
  currentAgent: string;
  prompt: string;
  purpose: "collaborate" | "handoff" | "owner_summary";
}): FinalizedMsgContext {
  const sessionKey =
    replaceSessionKeyAgent(params.routeSessionKey ?? params.ctx.SessionKey, params.targetAgentId) ??
    params.ctx.SessionKey;
  return finalizeInboundContext({
    ...params.ctx,
    Body: params.prompt,
    BodyForAgent: params.prompt,
    BodyForCommands: params.prompt,
    RawBody: params.prompt,
    CommandBody: params.prompt,
    CommandSource: "text",
    SessionKey: sessionKey,
    ParentSessionKey: replaceSessionKeyAgent(params.ctx.ParentSessionKey, params.targetAgentId),
    CommandTargetSessionKey: replaceSessionKeyAgent(
      params.ctx.CommandTargetSessionKey,
      params.targetAgentId,
    ),
    OriginatingChannel: "sessions_send",
    OriginatingTo: `session:collaboration:${params.purpose}:${params.targetAgentId}`,
    MessageSid: deriveNestedMessageId({
      ctx: params.ctx,
      purpose: params.purpose,
      agentId: params.targetAgentId,
    }),
    CollaborationContext: cloneNestedCollaborationContext({
      ctx: params.ctx,
      currentAgent: params.currentAgent,
    }),
  });
}

function resolveOwnerFallbackExecution(
  execution: ReturnType<typeof executeActionPlan>,
): ReturnType<typeof executeActionPlan> {
  return {
    ...execution,
    nextOwner: execution.owner,
    replyMode: "direct_reply",
    transport: undefined,
    shouldInvokeTargetAgent: false,
    shouldEmitReply: true,
    visibleSpeaker: execution.owner,
    publicMentionAgentIds: [],
    preferredDeliveryMode: undefined,
  };
}

function resolveTargetReplyFallbackExecution(
  execution: ReturnType<typeof executeActionPlan>,
): ReturnType<typeof executeActionPlan> {
  return {
    ...execution,
    replyMode: "target_reply",
    transport: undefined,
    shouldInvokeTargetAgent: false,
    shouldEmitReply: true,
    visibleSpeaker: execution.targetAgentId ?? execution.visibleSpeaker,
    publicMentionAgentIds: [],
    preferredDeliveryMode: undefined,
  };
}

function applyExecutionToPayload(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  payload: ReplyPayload;
  execution: ReturnType<typeof executeActionPlan>;
}): ReplyPayload | null {
  const strippedPayload = stripCollaborationChannelData(params.payload);
  if (!params.execution.shouldEmitReply) {
    return null;
  }

  const text = strippedPayload.text?.trim();
  if (!text) {
    return applyCollaborationDeliveryChannelData(
      strippedPayload,
      resolveCollaborationDeliveryChannelDataForSpeaker({
        cfg: params.cfg,
        ctx: params.ctx,
        visibleSpeaker: params.execution.visibleSpeaker,
      }),
    );
  }

  const context = params.ctx.CollaborationContext;
  if (!context) {
    return strippedPayload;
  }
  const delivery = buildSurfaceDeliveryPlan({
    context,
    execution: params.execution,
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

async function persistCollaborationOwner(params: {
  cfg: OpenClawConfig;
  route: CollaborationRouteSessionState;
  nextOwner: string;
}) {
  const routeSessionKey = params.route.routeSessionKey?.trim();
  const routeStorePath = params.route.routeStorePath?.trim();
  if (!routeSessionKey || !routeStorePath) {
    return;
  }
  const normalizedNextOwner = normalizeAgentId(params.nextOwner);
  const storedOwner =
    params.route.routeAgentId && params.route.routeAgentId === normalizedNextOwner
      ? undefined
      : normalizedNextOwner;
  await updateSessionStoreEntry({
    storePath: routeStorePath,
    sessionKey: routeSessionKey,
    update: async (entry) => {
      if (entry.collaborationOwnerAgentId === storedOwner) {
        return null;
      }
      return {
        collaborationOwnerAgentId: storedOwner,
      };
    },
  }).catch(() => {});
}

export function applyPersistedCollaborationOwnerToContext(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  routeSessionLookup?: {
    sessionKey?: string;
    entry?: SessionEntry;
  };
}): CollaborationRouteSessionState {
  const routeSessionKey = params.routeSessionLookup?.sessionKey ?? params.ctx.SessionKey;
  const routeAgentId = routeSessionKey
    ? resolveSessionAgentId({
        sessionKey: routeSessionKey,
        config: params.cfg,
      })
    : undefined;
  const routeStorePath = routeAgentId
    ? resolveStorePath({
        config: params.cfg,
        agentId: routeAgentId,
      })
    : undefined;
  const routeSessionEntry = params.routeSessionLookup?.entry;
  const requestedOwner = routeSessionEntry?.collaborationOwnerAgentId?.trim();
  const currentAgent = params.ctx.CollaborationContext?.currentAgent?.trim();
  const availableAgents = params.ctx.CollaborationContext?.availableAgents ?? [];

  if (!requestedOwner || !availableAgents.includes(requestedOwner)) {
    return {
      routeSessionKey,
      routeStorePath,
      routeSessionEntry,
      routeAgentId,
      activeOwnerAgentId: currentAgent || routeAgentId,
      effectiveSessionKey: params.ctx.SessionKey,
    };
  }

  const normalizedOwner = normalizeAgentId(requestedOwner);
  const effectiveSessionKey =
    replaceSessionKeyAgent(routeSessionKey ?? params.ctx.SessionKey, normalizedOwner) ??
    params.ctx.SessionKey;
  params.ctx.SessionKey = effectiveSessionKey;
  if (params.ctx.CommandTargetSessionKey) {
    params.ctx.CommandTargetSessionKey =
      replaceSessionKeyAgent(params.ctx.CommandTargetSessionKey, normalizedOwner) ??
      params.ctx.CommandTargetSessionKey;
  }
  if (params.ctx.CollaborationContext) {
    params.ctx.CollaborationContext = {
      ...params.ctx.CollaborationContext,
      currentAgent: normalizedOwner,
    };
  }

  return {
    routeSessionKey,
    routeStorePath,
    routeSessionEntry,
    routeAgentId,
    activeOwnerAgentId: normalizedOwner,
    effectiveSessionKey,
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

export async function applyCollaborationDeliveryToReplyPayload(params: {
  cfg: OpenClawConfig;
  ctx: FinalizedMsgContext;
  payload: ReplyPayload;
  state: CollaborationDispatchState;
  route: CollaborationRouteSessionState;
  invokeAgent: CollaborationAgentInvoker;
}): Promise<ReplyPayload | null> {
  const context = params.ctx.CollaborationContext;
  if (!context) {
    return stripCollaborationChannelData(params.payload);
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
  const strippedPayload = stripCollaborationChannelData(params.payload);
  const fallbackPayload = (payload: ReplyPayload = strippedPayload) =>
    applyExecutionToPayload({
      cfg: params.cfg,
      ctx: params.ctx,
      payload,
      execution: resolveOwnerFallbackExecution(execution),
    });
  const shouldInvokeInternally =
    execution.shouldInvokeTargetAgent &&
    (execution.type === "handoff" || execution.transport === "internal_action");

  if (!shouldInvokeInternally || !execution.targetAgentId) {
    await persistCollaborationOwner({
      cfg: params.cfg,
      route: params.route,
      nextOwner: execution.nextOwner,
    });
    return applyExecutionToPayload({
      cfg: params.cfg,
      ctx: params.ctx,
      payload: strippedPayload,
      execution,
    });
  }

  const ownerText = strippedPayload.text?.trim();
  if (!ownerText) {
    await persistCollaborationOwner({
      cfg: params.cfg,
      route: params.route,
      nextOwner: execution.owner,
    });
    return fallbackPayload();
  }

  let targetPayload: ReplyPayload | undefined;
  try {
    const nestedPurpose = execution.type === "handoff" ? "handoff" : "collaborate";
    targetPayload = pickFinalReplyPayload(
      await params.invokeAgent(
        buildNestedAgentContext({
          ctx: params.ctx,
          routeSessionKey: params.route.routeSessionKey,
          targetAgentId: execution.targetAgentId,
          currentAgent: execution.targetAgentId,
          prompt: buildTargetAgentPrompt({
            ctx: params.ctx,
            execution,
            ownerText,
          }),
          purpose: nestedPurpose,
        }),
      ),
    );
  } catch {
    targetPayload = undefined;
  }

  if (!targetPayload) {
    await persistCollaborationOwner({
      cfg: params.cfg,
      route: params.route,
      nextOwner: execution.owner,
    });
    return fallbackPayload();
  }

  if (execution.replyMode === "owner_summary") {
    let ownerSummaryPayload: ReplyPayload | undefined;
    try {
      ownerSummaryPayload = pickFinalReplyPayload(
        await params.invokeAgent(
          buildNestedAgentContext({
            ctx: params.ctx,
            routeSessionKey: params.route.routeSessionKey,
            targetAgentId: execution.owner,
            currentAgent: execution.owner,
            prompt: buildOwnerSummaryPrompt({
              ctx: params.ctx,
              execution,
              ownerText,
              targetText: targetPayload.text,
            }),
            purpose: "owner_summary",
          }),
        ),
      );
    } catch {
      ownerSummaryPayload = undefined;
    }

    await persistCollaborationOwner({
      cfg: params.cfg,
      route: params.route,
      nextOwner: execution.nextOwner,
    });

    if (ownerSummaryPayload) {
      return applyExecutionToPayload({
        cfg: params.cfg,
        ctx: params.ctx,
        payload: ownerSummaryPayload,
        execution,
      });
    }

    return applyExecutionToPayload({
      cfg: params.cfg,
      ctx: params.ctx,
      payload: targetPayload,
      execution: resolveTargetReplyFallbackExecution(execution),
    });
  }

  await persistCollaborationOwner({
    cfg: params.cfg,
    route: params.route,
    nextOwner: execution.nextOwner,
  });
  return applyExecutionToPayload({
    cfg: params.cfg,
    ctx: params.ctx,
    payload: targetPayload,
    execution,
  });
}
