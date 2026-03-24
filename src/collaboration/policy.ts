import type {
  CollaborationAgentTransport,
  CollaborationConfig,
  CollaborationGroupWakePolicy,
  CollaborationSpeakerMode,
  CollaborationVisibility,
  OpenClawConfig,
} from "../config/config.js";

export type EffectiveCollaborationPolicy = {
  groupWakePolicy: CollaborationGroupWakePolicy;
  defaultSpeakerMode: CollaborationSpeakerMode;
  agentToAgentTransport: CollaborationAgentTransport;
  defaultCollaborationVisibility: CollaborationVisibility;
};

const DEFAULT_POLICY: EffectiveCollaborationPolicy = {
  groupWakePolicy: "explicit_mention_only",
  defaultSpeakerMode: "single_owner",
  agentToAgentTransport: "internal_action",
  defaultCollaborationVisibility: "internal",
};

export function resolveCollaborationPolicy(
  cfg: Pick<OpenClawConfig, "collaboration"> | { collaboration?: CollaborationConfig },
): EffectiveCollaborationPolicy {
  return {
    groupWakePolicy: cfg.collaboration?.groupWakePolicy ?? DEFAULT_POLICY.groupWakePolicy,
    defaultSpeakerMode: cfg.collaboration?.defaultSpeakerMode ?? DEFAULT_POLICY.defaultSpeakerMode,
    agentToAgentTransport:
      cfg.collaboration?.agentToAgentTransport ?? DEFAULT_POLICY.agentToAgentTransport,
    defaultCollaborationVisibility:
      cfg.collaboration?.defaultCollaborationVisibility ??
      DEFAULT_POLICY.defaultCollaborationVisibility,
  };
}
