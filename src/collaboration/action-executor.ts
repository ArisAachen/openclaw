import type {
  CollaborationAgentTransport,
  CollaborationVisibility,
  OpenClawConfig,
} from "../config/config.js";
import { resolveCollaborationPolicy } from "./policy.js";
import { parseActionPlan, type ActionPlan, type CollaborationContext } from "./protocol.js";

export type ActionExecutionResult = {
  type: ActionPlan["type"];
  owner: string;
  nextOwner: string;
  targetAgentId?: string;
  visibility: CollaborationVisibility;
  replyMode: ActionPlan["replyMode"] extends infer T ? Exclude<T, undefined> : never;
  transport?: CollaborationAgentTransport;
  shouldInvokeTargetAgent: boolean;
  shouldEmitReply: boolean;
  visibleSpeaker?: string;
  publicMentionAgentIds: string[];
  preferredDeliveryMode?: "public_mention";
};

function resolveDefaultReplyMode(params: {
  type: ActionPlan["type"];
  defaultSpeakerMode: ReturnType<typeof resolveCollaborationPolicy>["defaultSpeakerMode"];
}): NonNullable<ActionPlan["replyMode"]> {
  switch (params.type) {
    case "reply":
      return "direct_reply";
    case "collaborate":
      return params.defaultSpeakerMode === "multi_speaker" ? "target_reply" : "owner_summary";
    case "handoff":
      return "target_reply";
    case "noop":
      return "no_reply";
  }
}

function resolveVisibleSpeaker(params: {
  owner: string;
  targetAgentId?: string;
  replyMode: NonNullable<ActionPlan["replyMode"]>;
}): string | undefined {
  switch (params.replyMode) {
    case "direct_reply":
    case "owner_summary":
      return params.owner;
    case "target_reply":
      if (!params.targetAgentId) {
        throw new Error("replyMode target_reply requires targetAgentId.");
      }
      return params.targetAgentId;
    case "no_reply":
      return undefined;
  }
}

export function executeActionPlan(params: {
  cfg: OpenClawConfig;
  context: CollaborationContext;
  plan: unknown;
}): ActionExecutionResult {
  const plan = parseActionPlan(params.plan);
  const policy = resolveCollaborationPolicy(params.cfg);
  const availableAgents = new Set(params.context.availableAgents);

  if (plan.owner !== params.context.currentAgent) {
    throw new Error(
      `ActionPlan owner "${plan.owner}" must match currentAgent "${params.context.currentAgent}".`,
    );
  }
  if (!availableAgents.has(plan.owner)) {
    throw new Error(`ActionPlan owner "${plan.owner}" must be included in availableAgents.`);
  }
  if (plan.targetAgentId && !availableAgents.has(plan.targetAgentId)) {
    throw new Error(
      `ActionPlan targetAgentId "${plan.targetAgentId}" must be included in availableAgents.`,
    );
  }
  if (
    (plan.type === "collaborate" || plan.type === "handoff") &&
    plan.targetAgentId === plan.owner
  ) {
    throw new Error(`ActionPlan targetAgentId "${plan.targetAgentId}" must differ from owner.`);
  }

  const visibility = plan.visibility ?? policy.defaultCollaborationVisibility;
  const replyMode =
    plan.replyMode ??
    resolveDefaultReplyMode({
      type: plan.type,
      defaultSpeakerMode: policy.defaultSpeakerMode,
    });
  const transport = plan.type === "collaborate" ? policy.agentToAgentTransport : undefined;
  const visibleSpeaker = resolveVisibleSpeaker({
    owner: plan.owner,
    targetAgentId: plan.targetAgentId,
    replyMode,
  });
  const preferredDeliveryMode =
    plan.type === "collaborate" && transport === "public_mention" ? "public_mention" : undefined;

  return {
    type: plan.type,
    owner: plan.owner,
    nextOwner: plan.type === "handoff" ? (plan.targetAgentId ?? plan.owner) : plan.owner,
    targetAgentId: plan.targetAgentId,
    visibility,
    replyMode,
    transport,
    shouldInvokeTargetAgent: plan.type === "collaborate" || plan.type === "handoff",
    shouldEmitReply: replyMode !== "no_reply",
    visibleSpeaker,
    publicMentionAgentIds: preferredDeliveryMode && plan.targetAgentId ? [plan.targetAgentId] : [],
    preferredDeliveryMode,
  };
}
