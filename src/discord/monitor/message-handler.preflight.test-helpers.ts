import { ChannelType } from "@buape/carbon";
import { setRuntimeConfigSnapshot, type OpenClawConfig } from "../../config/config.js";
import type { preflightDiscordMessage } from "./message-handler.preflight.js";
import { createNoopThreadBindingManager } from "./thread-bindings.js";

export type DiscordConfig = NonNullable<OpenClawConfig["channels"]>["discord"];
export type DiscordMessageEvent = import("./listeners.js").DiscordMessageEvent;
export type DiscordClient = import("@buape/carbon").Client;

function withDiscordRouteDefaults(cfg: OpenClawConfig): OpenClawConfig {
  const legacyList = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
  const members =
    Array.isArray(cfg.agents?.members) && cfg.agents.members.length > 0
      ? cfg.agents.members
      : legacyList;
  const bindings = Array.isArray(cfg.bindings) ? cfg.bindings : [];
  const fallbackAgentId =
    legacyList.find((entry) => entry.default === true)?.id?.trim() ||
    (typeof members[0]?.id === "string" ? members[0].id.trim() : "") ||
    (typeof bindings[0]?.agentId === "string" ? bindings[0].agentId.trim() : "") ||
    "main";
  const normalizedMembers =
    members.length > 0
      ? members.map((member) => ({
          ...member,
          workspace: member.workspace?.trim() || "/tmp/openclaw-discord",
        }))
      : [
          {
            id: fallbackAgentId,
            workspace: "/tmp/openclaw-discord",
            identity: { publicMention: "@bot" },
          },
        ];

  return {
    ...cfg,
    agents: {
      ...cfg.agents,
      defaults: {
        workspace: "/tmp/openclaw-discord",
        ...cfg.agents?.defaults,
      },
      members: normalizedMembers,
    },
    bindings:
      Array.isArray(cfg.bindings) && Object.hasOwn(cfg, "bindings")
        ? cfg.bindings
        : [{ agentId: fallbackAgentId, match: { channel: "discord" } }],
  };
}

export const DEFAULT_PREFLIGHT_CFG = {
  agents: {
    defaults: { workspace: "/tmp/openclaw-discord" },
    members: [
      { id: "main", workspace: "/tmp/openclaw-discord", identity: { publicMention: "@bot" } },
    ],
  },
  bindings: [{ agentId: "main", match: { channel: "discord" } }],
  session: {
    mainKey: "main",
    scope: "per-sender",
  },
} as OpenClawConfig;

export function createGuildTextClient(channelId: string): DiscordClient {
  return {
    fetchChannel: async (id: string) => {
      if (id === channelId) {
        return {
          id: channelId,
          type: ChannelType.GuildText,
          name: "general",
        };
      }
      return null;
    },
  } as unknown as DiscordClient;
}

export function createGuildEvent(params: {
  channelId: string;
  guildId: string;
  author: import("@buape/carbon").Message["author"];
  message: import("@buape/carbon").Message;
  includeGuildObject?: boolean;
}): DiscordMessageEvent {
  return {
    channel_id: params.channelId,
    guild_id: params.guildId,
    ...(params.includeGuildObject === false
      ? {}
      : {
          guild: {
            id: params.guildId,
            name: "Guild One",
          },
        }),
    author: params.author,
    message: params.message,
  } as unknown as DiscordMessageEvent;
}

export function createDiscordMessage(params: {
  id: string;
  channelId: string;
  content: string;
  author: {
    id: string;
    bot: boolean;
    username?: string;
  };
  mentionedUsers?: Array<{ id: string }>;
  mentionedEveryone?: boolean;
  attachments?: Array<Record<string, unknown>>;
}): import("@buape/carbon").Message {
  return {
    id: params.id,
    content: params.content,
    timestamp: new Date().toISOString(),
    channelId: params.channelId,
    attachments: params.attachments ?? [],
    mentionedUsers: params.mentionedUsers ?? [],
    mentionedRoles: [],
    mentionedEveryone: params.mentionedEveryone ?? false,
    author: params.author,
  } as unknown as import("@buape/carbon").Message;
}

export function createDiscordPreflightArgs(params: {
  cfg: OpenClawConfig;
  discordConfig: DiscordConfig;
  data: DiscordMessageEvent;
  client: DiscordClient;
  botUserId?: string;
}): Parameters<typeof preflightDiscordMessage>[0] {
  const normalizedCfg = withDiscordRouteDefaults(params.cfg);
  setRuntimeConfigSnapshot(normalizedCfg);
  return {
    cfg: normalizedCfg,
    discordConfig: params.discordConfig,
    accountId: "default",
    token: "token",
    runtime: {} as import("../../runtime.js").RuntimeEnv,
    botUserId: params.botUserId ?? "openclaw-bot",
    guildHistories: new Map(),
    historyLimit: 0,
    mediaMaxBytes: 1_000_000,
    textLimit: 2_000,
    replyToMode: "all",
    dmEnabled: true,
    groupDmEnabled: true,
    ackReactionScope: "direct",
    groupPolicy: "open",
    threadBindings: createNoopThreadBindingManager("default"),
    data: params.data,
    client: params.client,
  };
}
