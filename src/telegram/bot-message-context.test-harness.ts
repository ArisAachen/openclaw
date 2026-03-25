import { vi } from "vitest";
import {
  clearRuntimeConfigSnapshot,
  setRuntimeConfigSnapshot,
  type OpenClawConfig,
} from "../config/config.js";
import {
  buildTelegramMessageContext,
  type BuildTelegramMessageContextParams,
  type TelegramMediaRef,
} from "./bot-message-context.js";

export const baseTelegramMessageContextConfig = {
  agents: {
    defaults: { model: "anthropic/claude-opus-4-5", workspace: "/tmp/openclaw" },
    members: [{ id: "main", workspace: "/tmp/openclaw", identity: { publicMention: "@bot" } }],
  },
  entrypoints: {
    telegram: { agentId: "main" },
  },
  channels: { telegram: {} },
} as never;

function withTelegramRouteDefaults(cfg: Record<string, unknown>) {
  const typed = cfg as {
    agents?: {
      defaults?: Record<string, unknown>;
      members?: Array<Record<string, unknown>>;
      list?: Array<Record<string, unknown>>;
    };
    entrypoints?: Record<string, unknown>;
  };
  const legacyList = Array.isArray(typed.agents?.list) ? typed.agents.list : [];
  const members =
    Array.isArray(typed.agents?.members) && typed.agents.members.length > 0
      ? typed.agents.members
      : legacyList;
  const entrypoints = typed.entrypoints ?? {};
  const legacyDefaultAgentId =
    legacyList.find((entry) => entry.default === true)?.id ?? legacyList[0]?.id ?? members[0]?.id;
  const explicitAgentId =
    typeof (entrypoints.telegram as { agentId?: unknown } | undefined)?.agentId === "string"
      ? (entrypoints.telegram as { agentId: string }).agentId.trim() || undefined
      : undefined;
  const fallbackAgentId =
    explicitAgentId ||
    (typeof legacyDefaultAgentId === "string" ? legacyDefaultAgentId.trim() : "") ||
    "main";
  const normalizedMembers =
    members.length > 0
      ? members.map((member) => ({
          ...member,
          workspace:
            typeof member.workspace === "string" && member.workspace.trim()
              ? member.workspace
              : "/tmp/openclaw",
        }))
      : [{ id: fallbackAgentId, workspace: "/tmp/openclaw", identity: { publicMention: "@bot" } }];

  return {
    ...typed,
    agents: {
      ...typed.agents,
      defaults: {
        workspace: "/tmp/openclaw",
        ...typed.agents?.defaults,
      },
      members: normalizedMembers,
    },
    entrypoints: {
      ...entrypoints,
      telegram: {
        ...(entrypoints.telegram as Record<string, unknown> | undefined),
        agentId:
          typeof (entrypoints.telegram as { agentId?: unknown } | undefined)?.agentId === "string"
            ? (entrypoints.telegram as { agentId: string }).agentId
            : fallbackAgentId,
      },
    },
  };
}

type BuildTelegramMessageContextForTestParams = {
  message: Record<string, unknown>;
  allMedia?: TelegramMediaRef[];
  options?: BuildTelegramMessageContextParams["options"];
  cfg?: Record<string, unknown>;
  accountId?: string;
  resolveGroupActivation?: BuildTelegramMessageContextParams["resolveGroupActivation"];
  resolveGroupRequireMention?: BuildTelegramMessageContextParams["resolveGroupRequireMention"];
  resolveTelegramGroupConfig?: BuildTelegramMessageContextParams["resolveTelegramGroupConfig"];
};

export async function buildTelegramMessageContextForTest(
  params: BuildTelegramMessageContextForTestParams,
): Promise<Awaited<ReturnType<typeof buildTelegramMessageContext>>> {
  const normalizedCfg = withTelegramRouteDefaults(
    (params.cfg ?? baseTelegramMessageContextConfig) as never,
  ) as OpenClawConfig;
  setRuntimeConfigSnapshot(normalizedCfg);
  try {
    return await buildTelegramMessageContext({
      primaryCtx: {
        message: {
          message_id: 1,
          date: 1_700_000_000,
          text: "hello",
          from: { id: 42, first_name: "Alice" },
          ...params.message,
        },
        me: { id: 7, username: "bot" },
      } as never,
      allMedia: params.allMedia ?? [],
      storeAllowFrom: [],
      options: params.options ?? {},
      bot: {
        api: {
          sendChatAction: vi.fn(),
          setMessageReaction: vi.fn(),
        },
      } as never,
      cfg: normalizedCfg as never,
      account: { accountId: params.accountId ?? "default" } as never,
      historyLimit: 0,
      groupHistories: new Map(),
      dmPolicy: "open",
      allowFrom: [],
      groupAllowFrom: [],
      ackReactionScope: "off",
      logger: { info: vi.fn() },
      resolveGroupActivation: params.resolveGroupActivation ?? (() => undefined),
      resolveGroupRequireMention: params.resolveGroupRequireMention ?? (() => false),
      resolveTelegramGroupConfig:
        params.resolveTelegramGroupConfig ??
        (() => ({
          groupConfig: { requireMention: false },
          topicConfig: undefined,
        })),
      sendChatActionHandler: { sendChatAction: vi.fn() } as never,
    });
  } finally {
    clearRuntimeConfigSnapshot();
  }
}
