import { z } from "zod";
import {
  BlockStreamingCoalesceSchema,
  DmPolicySchema,
  GroupPolicySchema,
  MarkdownConfigSchema,
  SecretInputSchema,
  requireOpenAllowFrom,
} from "./zod-schema.core.js";
import { sensitive } from "./zod-schema.sensitive.js";

const MattermostSurfaceCommandsSchema = z
  .object({
    native: z.union([z.boolean(), z.literal("auto")]).optional(),
    nativeSkills: z.union([z.boolean(), z.literal("auto")]).optional(),
    callbackPath: z.string().optional(),
    callbackUrl: z.string().optional(),
  })
  .strict()
  .optional();

const MattermostSurfaceInteractionsSchema = z
  .object({
    callbackBaseUrl: z.string().optional(),
    allowedSourceIps: z.array(z.string()).optional(),
  })
  .strict()
  .optional();

const MattermostSurfaceActionsSchema = z
  .object({
    reactions: z.boolean().optional(),
  })
  .strict()
  .optional();

const MattermostSurfaceSharedSchemaBase = z
  .object({
    name: z.string().optional(),
    capabilities: z.array(z.string()).optional(),
    dangerouslyAllowNameMatching: z.boolean().optional(),
    markdown: MarkdownConfigSchema,
    enabled: z.boolean().optional(),
    configWrites: z.boolean().optional(),
    baseUrl: z.string().optional(),
    chatmode: z.enum(["oncall", "onmessage", "onchar"]).optional(),
    oncharPrefixes: z.array(z.string()).optional(),
    requireMention: z.boolean().optional(),
    dmPolicy: DmPolicySchema.optional(),
    allowFrom: z.array(z.union([z.string(), z.number()])).optional(),
    groupAllowFrom: z.array(z.union([z.string(), z.number()])).optional(),
    groupPolicy: GroupPolicySchema.optional(),
    textChunkLimit: z.number().int().positive().optional(),
    chunkMode: z.enum(["length", "newline"]).optional(),
    blockStreaming: z.boolean().optional(),
    blockStreamingCoalesce: BlockStreamingCoalesceSchema.optional(),
    replyToMode: z.enum(["off", "first", "all"]).optional(),
    responsePrefix: z.string().optional(),
    actions: MattermostSurfaceActionsSchema,
    commands: MattermostSurfaceCommandsSchema,
    interactions: MattermostSurfaceInteractionsSchema,
  })
  .strict();

const MattermostSurfaceDefaultsSchema = MattermostSurfaceSharedSchemaBase.superRefine(
  (value, ctx) => {
    requireOpenAllowFrom({
      policy: value.dmPolicy,
      allowFrom: value.allowFrom,
      ctx,
      path: ["allowFrom"],
      message:
        'surfaces.mattermost.defaults.dmPolicy="open" requires surfaces.mattermost.defaults.allowFrom to include "*"',
    });
  },
);

const MattermostSurfaceAccountSchema = MattermostSurfaceSharedSchemaBase.extend({
  botToken: SecretInputSchema.optional().register(sensitive),
}).superRefine((value, ctx) => {
  requireOpenAllowFrom({
    policy: value.dmPolicy,
    allowFrom: value.allowFrom,
    ctx,
    path: ["allowFrom"],
    message:
      'surfaces.mattermost.accounts.*.dmPolicy="open" requires surfaces.mattermost.accounts.*.allowFrom to include "*"',
  });
});

export const AgentSurfacesSchema = z
  .object({
    mattermost: z
      .object({
        enabled: z.boolean().optional(),
        accountId: z.string().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .optional();

export const SurfacesSchema = z
  .object({
    mattermost: z
      .object({
        defaults: MattermostSurfaceDefaultsSchema.optional(),
        accounts: z.record(z.string(), MattermostSurfaceAccountSchema.optional()).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .optional();
