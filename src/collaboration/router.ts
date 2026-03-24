import type { OpenClawConfig } from "../config/config.js";
import { resolveCollaborationPolicy, type EffectiveCollaborationPolicy } from "./policy.js";
import type { CollaborationContext } from "./protocol.js";

export type CollaborationWakeReason =
  | "direct_context"
  | "explicit_mention"
  | "owner_continuation"
  | "open_group"
  | "not_woken";

export type CollaborationRoutingDecision = {
  owner: string;
  shouldHandle: boolean;
  wakeReason: CollaborationWakeReason;
  explicitTargets: string[];
  semanticTargets: string[];
  suggestedCollaborators: string[];
  policy: EffectiveCollaborationPolicy;
};

function uniqueAgentIds(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function routeCollaboration(params: {
  cfg: OpenClawConfig;
  context: CollaborationContext;
  hasActiveOwner?: boolean;
}): CollaborationRoutingDecision {
  const policy = resolveCollaborationPolicy(params.cfg);
  const { context } = params;
  const explicitTargets = uniqueAgentIds(context.explicitMentions);
  const semanticTargets = uniqueAgentIds(context.semanticReferences);
  const suggestedCollaborators = uniqueAgentIds([...explicitTargets, ...semanticTargets]).filter(
    (agentId) => agentId !== context.currentAgent,
  );

  if (context.interactionKind !== "group_message") {
    return {
      owner: context.currentAgent,
      shouldHandle: true,
      wakeReason: "direct_context",
      explicitTargets,
      semanticTargets,
      suggestedCollaborators,
      policy,
    };
  }

  const currentAgentExplicitlyMentioned = explicitTargets.includes(context.currentAgent);
  switch (policy.groupWakePolicy) {
    case "explicit_mention_only":
      return {
        owner: context.currentAgent,
        shouldHandle: currentAgentExplicitlyMentioned,
        wakeReason: currentAgentExplicitlyMentioned ? "explicit_mention" : "not_woken",
        explicitTargets,
        semanticTargets,
        suggestedCollaborators,
        policy,
      };
    case "current_owner_or_explicit_mention":
      return {
        owner: context.currentAgent,
        shouldHandle: currentAgentExplicitlyMentioned || params.hasActiveOwner === true,
        wakeReason: currentAgentExplicitlyMentioned
          ? "explicit_mention"
          : params.hasActiveOwner === true
            ? "owner_continuation"
            : "not_woken",
        explicitTargets,
        semanticTargets,
        suggestedCollaborators,
        policy,
      };
    case "open":
      return {
        owner: context.currentAgent,
        shouldHandle: true,
        wakeReason: currentAgentExplicitlyMentioned ? "explicit_mention" : "open_group",
        explicitTargets,
        semanticTargets,
        suggestedCollaborators,
        policy,
      };
  }
}
