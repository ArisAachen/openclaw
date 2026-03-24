export type CollaborationGroupWakePolicy =
  | "explicit_mention_only"
  | "current_owner_or_explicit_mention"
  | "open";

export type CollaborationSpeakerMode = "single_owner" | "multi_speaker";

export type CollaborationAgentTransport = "internal_action" | "public_mention";

export type CollaborationVisibility = "internal" | "public";

export type CollaborationConfig = {
  /** Controls which conditions formally wake agents in group conversations. */
  groupWakePolicy?: CollaborationGroupWakePolicy;
  /** Controls who speaks publicly after collaboration occurs. */
  defaultSpeakerMode?: CollaborationSpeakerMode;
  /** Controls the default transport used when agents collaborate. */
  agentToAgentTransport?: CollaborationAgentTransport;
  /** Controls whether collaboration is internal or public by default. */
  defaultCollaborationVisibility?: CollaborationVisibility;
};
