import { z } from "zod";

const NonEmptyStringSchema = z.string().trim().min(1);

export const CollaborationSurfaceSchema = z.enum([
  "mattermost",
  "telegram",
  "voice_call",
  "webhook",
]);

export const CollaborationEntrypointSchema = z.enum([
  "message",
  "interaction",
  "slash_command",
  "webhook",
]);

export const InteractionKindSchema = z.enum([
  "dm_message",
  "group_message",
  "thread_message",
  "slash_command",
  "interaction_callback",
  "webhook_event",
]);

export const ActionPlanTypeSchema = z.enum(["reply", "collaborate", "handoff", "noop"]);

export const ActionPlanVisibilitySchema = z.enum(["internal", "public"]);

export const ActionPlanReplyModeSchema = z.enum([
  "direct_reply",
  "owner_summary",
  "target_reply",
  "no_reply",
]);

export const SurfaceDeliveryModeSchema = z.enum([
  "channel_reply",
  "thread_reply",
  "dm_reply",
  "public_mention",
  "interaction_response",
  "no_output",
]);

export const SenderRefSchema = z
  .object({
    id: NonEmptyStringSchema,
    displayName: NonEmptyStringSchema,
  })
  .strict();

export const AttachmentRefSchema = z
  .object({
    id: NonEmptyStringSchema,
    name: NonEmptyStringSchema.optional(),
    mimeType: NonEmptyStringSchema.optional(),
    url: NonEmptyStringSchema.optional(),
  })
  .strict();

export const CommandRefSchema = z
  .object({
    name: NonEmptyStringSchema,
    raw: NonEmptyStringSchema.optional(),
    args: z.array(z.string()).optional(),
  })
  .strict();

export const InboundMessageSchema = z
  .object({
    text: z.string(),
    attachments: z.array(AttachmentRefSchema).optional(),
    command: CommandRefSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasText = value.text.trim().length > 0;
    const hasAttachments = (value.attachments?.length ?? 0) > 0;
    const hasCommand = value.command !== undefined;
    if (hasText || hasAttachments || hasCommand) {
      return;
    }
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message:
        "Inbound message must provide at least one of text, attachments, or command payload.",
    });
  });

export const SurfaceInboundEventSchema = z
  .object({
    surface: CollaborationSurfaceSchema,
    entrypoint: CollaborationEntrypointSchema,
    accountId: NonEmptyStringSchema,
    sessionId: NonEmptyStringSchema,
    threadId: NonEmptyStringSchema.nullish(),
    interactionKind: InteractionKindSchema,
    sender: SenderRefSchema,
    message: InboundMessageSchema,
  })
  .strict();

export const GroupAgentMentionSchema = z
  .object({
    agentId: NonEmptyStringSchema,
    publicMention: z
      .string()
      .trim()
      .min(2)
      .refine((value) => value.startsWith("@"), {
        message: "publicMention must start with @.",
      }),
    displayName: NonEmptyStringSchema.optional(),
  })
  .strict();

export const GroupEntityRefSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("user"),
      id: NonEmptyStringSchema,
      displayName: NonEmptyStringSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("agent"),
      agentId: NonEmptyStringSchema,
      displayName: NonEmptyStringSchema,
    })
    .strict(),
]);

export const CollaborationContextSchema = z
  .object({
    surface: CollaborationSurfaceSchema,
    entrypoint: CollaborationEntrypointSchema,
    sessionId: NonEmptyStringSchema,
    threadId: NonEmptyStringSchema.nullish(),
    interactionKind: InteractionKindSchema,
    currentAgent: NonEmptyStringSchema,
    availableAgents: z.array(NonEmptyStringSchema),
    explicitMentions: z.array(NonEmptyStringSchema),
    semanticReferences: z.array(NonEmptyStringSchema),
    GroupMembers: z.array(GroupEntityRefSchema).optional(),
    GroupAgentMentions: z.array(GroupAgentMentionSchema).optional(),
    GroupRecentSpeakers: z.array(GroupEntityRefSchema).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const available = new Set(value.availableAgents);
    if (!available.has(value.currentAgent)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currentAgent"],
        message: "currentAgent must be included in availableAgents.",
      });
    }

    for (const [index, agentId] of value.explicitMentions.entries()) {
      if (!available.has(agentId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["explicitMentions", index],
          message: "explicitMentions must be a subset of availableAgents.",
        });
      }
    }

    for (const [index, agentId] of value.semanticReferences.entries()) {
      if (!available.has(agentId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["semanticReferences", index],
          message: "semanticReferences must be a subset of availableAgents.",
        });
      }
    }

    for (const [index, mention] of (value.GroupAgentMentions ?? []).entries()) {
      if (!available.has(mention.agentId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["GroupAgentMentions", index, "agentId"],
          message: "GroupAgentMentions.agentId must be included in availableAgents.",
        });
      }
    }
  });

export const ActionPlanSchema = z
  .object({
    type: ActionPlanTypeSchema,
    owner: NonEmptyStringSchema,
    targetAgentId: NonEmptyStringSchema.optional(),
    visibility: ActionPlanVisibilitySchema.optional(),
    replyMode: ActionPlanReplyModeSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.type === "collaborate" || value.type === "handoff") && !value.targetAgentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetAgentId"],
        message: "targetAgentId is required when type is collaborate or handoff.",
      });
    }
    if (value.type === "noop" && value.replyMode && value.replyMode !== "no_reply") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["replyMode"],
        message: 'replyMode must be "no_reply" when type is noop.',
      });
    }
  });

export const SurfaceDeliveryPlanSchema = z
  .object({
    deliverAs: SurfaceDeliveryModeSchema,
    visibleSpeaker: NonEmptyStringSchema.optional(),
    text: z.string().optional(),
    targetThreadId: NonEmptyStringSchema.nullish(),
    publicMentions: z.array(NonEmptyStringSchema).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.deliverAs === "no_output") {
      return;
    }
    if (!value.visibleSpeaker) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["visibleSpeaker"],
        message: "visibleSpeaker is required when deliverAs is not no_output.",
      });
    }
    if (!value.text || value.text.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "text is required when deliverAs is not no_output.",
      });
    }
  });

export type SenderRef = z.infer<typeof SenderRefSchema>;
export type AttachmentRef = z.infer<typeof AttachmentRefSchema>;
export type CommandRef = z.infer<typeof CommandRefSchema>;
export type InboundMessage = z.infer<typeof InboundMessageSchema>;
export type SurfaceInboundEvent = z.infer<typeof SurfaceInboundEventSchema>;
export type GroupEntityRef = z.infer<typeof GroupEntityRefSchema>;
export type GroupAgentMention = z.infer<typeof GroupAgentMentionSchema>;
export type CollaborationContext = z.infer<typeof CollaborationContextSchema>;
export type ActionPlan = z.infer<typeof ActionPlanSchema>;
export type SurfaceDeliveryPlan = z.infer<typeof SurfaceDeliveryPlanSchema>;

export function parseSurfaceInboundEvent(input: unknown): SurfaceInboundEvent {
  return SurfaceInboundEventSchema.parse(input);
}

export function parseCollaborationContext(input: unknown): CollaborationContext {
  return CollaborationContextSchema.parse(input);
}

export function parseActionPlan(input: unknown): ActionPlan {
  return ActionPlanSchema.parse(input);
}

export function parseSurfaceDeliveryPlan(input: unknown): SurfaceDeliveryPlan {
  return SurfaceDeliveryPlanSchema.parse(input);
}
