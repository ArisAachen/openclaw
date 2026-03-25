import { Mock, vi } from "vitest";

type SlackHandler = (args: unknown) => Promise<void>;
type SlackProviderMonitor = (params: {
  botToken: string;
  appToken: string;
  abortSignal: AbortSignal;
}) => Promise<unknown>;

type SlackTestState = {
  config: Record<string, unknown>;
  sendMock: Mock<(...args: unknown[]) => Promise<unknown>>;
  replyMock: Mock<(...args: unknown[]) => unknown>;
  updateLastRouteMock: Mock<(...args: unknown[]) => unknown>;
  reactMock: Mock<(...args: unknown[]) => unknown>;
  readAllowFromStoreMock: Mock<(...args: unknown[]) => Promise<unknown>>;
  upsertPairingRequestMock: Mock<(...args: unknown[]) => Promise<unknown>>;
};

const slackTestState: SlackTestState = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  sendMock: vi.fn(),
  replyMock: vi.fn(),
  updateLastRouteMock: vi.fn(),
  reactMock: vi.fn(),
  readAllowFromStoreMock: vi.fn(),
  upsertPairingRequestMock: vi.fn(),
}));

const slackBoltMockState = vi.hoisted(() => {
  const handlers = new Map<string, SlackHandler>();
  const client = {
    auth: { test: vi.fn().mockResolvedValue({ user_id: "bot-user" }) },
    conversations: {
      info: vi.fn().mockResolvedValue({
        channel: { name: "dm", is_im: true },
      }),
      replies: vi.fn().mockResolvedValue({ messages: [] }),
      history: vi.fn().mockResolvedValue({ messages: [] }),
    },
    users: {
      info: vi.fn().mockResolvedValue({
        user: { profile: { display_name: "Ada" } },
      }),
    },
    assistant: {
      threads: {
        setStatus: vi.fn().mockResolvedValue({ ok: true }),
      },
    },
    reactions: {
      add: (...args: unknown[]) => slackTestState.reactMock(...args),
    },
  };
  class App {
    client = client;
    event(name: string, handler: SlackHandler) {
      handlers.set(name, handler);
    }
    command() {
      /* no-op */
    }
    start = vi.fn().mockResolvedValue(undefined);
    stop = vi.fn().mockResolvedValue(undefined);
  }
  class HTTPReceiver {
    requestListener = vi.fn();
  }
  const boltExports = {
    App,
    HTTPReceiver,
    default: {
      App,
      HTTPReceiver,
      default: { App, HTTPReceiver },
    },
  };
  return { handlers, client, boltExports };
});

(globalThis as { __slackHandlers?: typeof slackBoltMockState.handlers }).__slackHandlers =
  slackBoltMockState.handlers;
(globalThis as { __slackClient?: typeof slackBoltMockState.client }).__slackClient =
  slackBoltMockState.client;
(
  globalThis as {
    __openclawSlackBoltExports?: typeof slackBoltMockState.boltExports;
  }
).__openclawSlackBoltExports = slackBoltMockState.boltExports;

export const getSlackTestState = (): SlackTestState => slackTestState;

function normalizeSlackTestConfig(config: Record<string, unknown>): Record<string, unknown> {
  const typed = config as {
    agents?: { defaults?: Record<string, unknown>; members?: Array<Record<string, unknown>> };
    bindings?: Array<Record<string, unknown>>;
  };
  const members = Array.isArray(typed.agents?.members) ? typed.agents.members : [];
  const bindings = Array.isArray(typed.bindings) ? typed.bindings : [];
  const defaultAgentId =
    (typeof members[0]?.id === "string" ? members[0].id.trim() : "") ||
    (typeof bindings[0]?.agentId === "string" ? bindings[0].agentId.trim() : "") ||
    "main";

  return {
    ...typed,
    agents: {
      ...typed.agents,
      defaults: {
        workspace: "/tmp/openclaw-slack",
        ...typed.agents?.defaults,
      },
      members:
        members.length > 0
          ? members
          : [
              {
                id: defaultAgentId,
                workspace: "/tmp/openclaw-slack",
                identity: { publicMention: "@bot" },
              },
            ],
    },
    bindings:
      Array.isArray(typed.bindings) && Object.hasOwn(typed, "bindings")
        ? typed.bindings
        : [{ agentId: defaultAgentId, match: { channel: "slack" } }],
  };
}

type SlackClient = {
  auth: { test: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>> };
  conversations: {
    info: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
    replies: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
    history: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
  };
  users: {
    info: Mock<(...args: unknown[]) => Promise<{ user: { profile: { display_name: string } } }>>;
  };
  assistant: {
    threads: {
      setStatus: Mock<(...args: unknown[]) => Promise<{ ok: boolean }>>;
    };
  };
  reactions: {
    add: (...args: unknown[]) => unknown;
  };
};

export const getSlackHandlers = () =>
  (
    globalThis as {
      __slackHandlers?: Map<string, SlackHandler>;
    }
  ).__slackHandlers;

export const getSlackClient = () => (globalThis as { __slackClient?: SlackClient }).__slackClient;

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function waitForSlackEvent(name: string) {
  for (let i = 0; i < 10; i += 1) {
    if (getSlackHandlers()?.has(name)) {
      return;
    }
    await flush();
  }
}

export function startSlackMonitor(
  monitorSlackProvider: SlackProviderMonitor,
  opts?: { botToken?: string; appToken?: string },
) {
  const controller = new AbortController();
  const run = monitorSlackProvider({
    botToken: opts?.botToken ?? "bot-token",
    appToken: opts?.appToken ?? "app-token",
    abortSignal: controller.signal,
  });
  return { controller, run };
}

export async function getSlackHandlerOrThrow(name: string) {
  await waitForSlackEvent(name);
  const handler = getSlackHandlers()?.get(name);
  if (!handler) {
    throw new Error(`Slack ${name} handler not registered`);
  }
  return handler;
}

export async function stopSlackMonitor(params: {
  controller: AbortController;
  run: Promise<unknown>;
}) {
  await flush();
  params.controller.abort();
  await params.run;
}

export async function runSlackEventOnce(
  monitorSlackProvider: SlackProviderMonitor,
  name: string,
  args: unknown,
  opts?: { botToken?: string; appToken?: string },
) {
  const { controller, run } = startSlackMonitor(monitorSlackProvider, opts);
  const handler = await getSlackHandlerOrThrow(name);
  await handler(args);
  await stopSlackMonitor({ controller, run });
}

export async function runSlackMessageOnce(
  monitorSlackProvider: SlackProviderMonitor,
  args: unknown,
  opts?: { botToken?: string; appToken?: string },
) {
  await runSlackEventOnce(monitorSlackProvider, "message", args, opts);
}

export const defaultSlackTestConfig = () => ({
  agents: {
    defaults: { workspace: "/tmp/openclaw-slack" },
    members: [
      { id: "main", workspace: "/tmp/openclaw-slack", identity: { publicMention: "@bot" } },
    ],
  },
  bindings: [{ agentId: "main", match: { channel: "slack" } }],
  messages: {
    responsePrefix: "PFX",
    ackReaction: "👀",
    ackReactionScope: "group-mentions",
  },
  channels: {
    slack: {
      dm: { enabled: true, policy: "open", allowFrom: ["*"] },
      groupPolicy: "open",
    },
  },
});

export function resetSlackTestState(config: Record<string, unknown> = defaultSlackTestConfig()) {
  slackTestState.config = config;
  slackTestState.sendMock.mockReset().mockResolvedValue(undefined);
  slackTestState.replyMock.mockReset();
  slackTestState.updateLastRouteMock.mockReset();
  slackTestState.reactMock.mockReset();
  slackTestState.readAllowFromStoreMock.mockReset().mockResolvedValue([]);
  slackTestState.upsertPairingRequestMock.mockReset().mockResolvedValue({
    code: "PAIRCODE",
    created: true,
  });
  getSlackHandlers()?.clear();
}

const configModule = await import("../config/config.js");
const replyModule = await import("../auto-reply/reply.js");
const resolveChannelsModule = await import("./resolve-channels.js");
const resolveUsersModule = await import("./resolve-users.js");
const sendModule = await import("./send.js");
const pairingStoreModule = await import("../pairing/pairing-store.js");
const sessionsModule = await import("../config/sessions.js");

vi.spyOn(configModule, "loadConfig").mockImplementation(
  () => normalizeSlackTestConfig(slackTestState.config) as never,
);
vi.spyOn(replyModule, "getReplyFromConfig").mockImplementation((...args) =>
  slackTestState.replyMock(...args),
);
vi.spyOn(resolveChannelsModule, "resolveSlackChannelAllowlist").mockImplementation(
  async ({ entries }: { entries: string[] }) =>
    entries.map((input) => ({ input, resolved: false })),
);
vi.spyOn(resolveUsersModule, "resolveSlackUserAllowlist").mockImplementation(
  async ({ entries }: { entries: string[] }) =>
    entries.map((input) => ({ input, resolved: false })),
);
vi.spyOn(sendModule, "sendMessageSlack").mockImplementation((...args) =>
  slackTestState.sendMock(...args),
);
vi.spyOn(pairingStoreModule, "readChannelAllowFromStore").mockImplementation((...args) =>
  slackTestState.readAllowFromStoreMock(...args),
);
vi.spyOn(pairingStoreModule, "upsertChannelPairingRequest").mockImplementation((...args) =>
  slackTestState.upsertPairingRequestMock(...args),
);
vi.spyOn(sessionsModule, "resolveStorePath").mockImplementation(
  () => "/tmp/openclaw-sessions.json",
);
vi.spyOn(sessionsModule, "updateLastRoute").mockImplementation((...args) =>
  slackTestState.updateLastRouteMock(...args),
);
vi.spyOn(sessionsModule, "resolveSessionKey").mockImplementation(vi.fn());
vi.spyOn(sessionsModule, "readSessionUpdatedAt").mockImplementation(() => undefined);
vi.spyOn(sessionsModule, "recordSessionMetaFromInbound").mockResolvedValue(undefined);

vi.mock("@slack/bolt", () => {
  return slackBoltMockState.boltExports;
});
