import { z } from "zod";
import { AgentDefaultsSchema } from "./zod-schema.agent-defaults.js";
import { AgentEntrySchema } from "./zod-schema.agent-runtime.js";
import { TranscribeAudioSchema } from "./zod-schema.core.js";

function normalizeIdentityToken(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

export const AgentsSchema = z
  .object({
    defaults: z.lazy(() => AgentDefaultsSchema).optional(),
    members: z.array(AgentEntrySchema).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const explicitOwners = new Map<string, string>();
    const semanticOwners = new Map<string, string>();
    const members = value.members ?? [];

    for (const [agentIndex, agent] of members.entries()) {
      const identity = agent.identity;
      if (!identity) {
        continue;
      }
      const agentId = agent.id.trim() || `<agent:${agentIndex}>`;

      const registerToken = (params: {
        bucket: Map<string, string>;
        raw: string | undefined;
        path: (string | number)[];
        kind: "explicit" | "semantic";
      }) => {
        const normalized = normalizeIdentityToken(params.raw);
        if (!normalized) {
          return;
        }
        const owner = params.bucket.get(normalized);
        if (owner && owner !== agentId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: params.path,
            message: `${params.kind} identity token "${params.raw?.trim()}" conflicts with agent "${owner}".`,
          });
          return;
        }
        if (owner === agentId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: params.path,
            message: `${params.kind} identity token "${params.raw?.trim()}" is duplicated within agent "${agentId}".`,
          });
          return;
        }
        params.bucket.set(normalized, agentId);
      };

      registerToken({
        bucket: explicitOwners,
        raw: identity.publicMention,
        path: ["members", agentIndex, "identity", "publicMention"],
        kind: "explicit",
      });

      for (const [aliasIndex, alias] of (identity.mentionAliases ?? []).entries()) {
        registerToken({
          bucket: explicitOwners,
          raw: alias,
          path: ["members", agentIndex, "identity", "mentionAliases", aliasIndex],
          kind: "explicit",
        });
      }

      registerToken({
        bucket: semanticOwners,
        raw: identity.displayName ?? identity.name,
        path: ["members", agentIndex, "identity", identity.displayName ? "displayName" : "name"],
        kind: "semantic",
      });

      for (const [aliasIndex, alias] of (identity.semanticAliases ?? []).entries()) {
        registerToken({
          bucket: semanticOwners,
          raw: alias,
          path: ["members", agentIndex, "identity", "semanticAliases", aliasIndex],
          kind: "semantic",
        });
      }
    }
  })
  .optional();

export const EntrypointsSchema = z.record(
  z.string(),
  z
    .object({
      agentId: z.string(),
    })
    .strict(),
);

const BindingMatchSchema = z
  .object({
    channel: z.string(),
    accountId: z.string().optional(),
    peer: z
      .object({
        kind: z.union([
          z.literal("direct"),
          z.literal("group"),
          z.literal("channel"),
          /** @deprecated Use `direct` instead. Kept for backward compatibility. */
          z.literal("dm"),
        ]),
        id: z.string(),
      })
      .strict()
      .optional(),
    guildId: z.string().optional(),
    teamId: z.string().optional(),
    roles: z.array(z.string()).optional(),
  })
  .strict();

const RouteBindingSchema = z
  .object({
    type: z.literal("route").optional(),
    agentId: z.string(),
    comment: z.string().optional(),
    match: BindingMatchSchema,
  })
  .strict();

const AcpBindingSchema = z
  .object({
    type: z.literal("acp"),
    agentId: z.string(),
    comment: z.string().optional(),
    match: BindingMatchSchema,
    acp: z
      .object({
        mode: z.enum(["persistent", "oneshot"]).optional(),
        label: z.string().optional(),
        cwd: z.string().optional(),
        backend: z.string().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const peerId = value.match.peer?.id?.trim() ?? "";
    if (!peerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["match", "peer"],
        message: "ACP bindings require match.peer.id to target a concrete conversation.",
      });
      return;
    }
    const channel = value.match.channel.trim().toLowerCase();
    if (channel !== "discord" && channel !== "telegram") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["match", "channel"],
        message: 'ACP bindings currently support only "discord" and "telegram" channels.',
      });
      return;
    }
    if (channel === "telegram" && !/^-\d+:topic:\d+$/.test(peerId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["match", "peer", "id"],
        message:
          "Telegram ACP bindings require canonical topic IDs in the form -1001234567890:topic:42.",
      });
    }
  });

export const BindingsSchema = z.array(z.union([RouteBindingSchema, AcpBindingSchema])).optional();

export const BroadcastStrategySchema = z.enum(["parallel", "sequential"]);

export const BroadcastSchema = z
  .object({
    strategy: BroadcastStrategySchema.optional(),
  })
  .catchall(z.array(z.string()))
  .optional();

export const AudioSchema = z
  .object({
    transcription: TranscribeAudioSchema,
  })
  .strict()
  .optional();
