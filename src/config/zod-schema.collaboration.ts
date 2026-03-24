import { z } from "zod";

export const CollaborationGroupWakePolicySchema = z.enum([
  "explicit_mention_only",
  "current_owner_or_explicit_mention",
  "open",
]);

export const CollaborationSpeakerModeSchema = z.enum(["single_owner", "multi_speaker"]);

export const CollaborationAgentTransportSchema = z.enum(["internal_action", "public_mention"]);

export const CollaborationVisibilitySchema = z.enum(["internal", "public"]);

export const CollaborationSchema = z
  .object({
    groupWakePolicy: CollaborationGroupWakePolicySchema.optional(),
    defaultSpeakerMode: CollaborationSpeakerModeSchema.optional(),
    agentToAgentTransport: CollaborationAgentTransportSchema.optional(),
    defaultCollaborationVisibility: CollaborationVisibilitySchema.optional(),
  })
  .strict()
  .optional();
