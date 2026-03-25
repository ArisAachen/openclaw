import type { OpenClawConfig } from "../../config/types.js";
import type { SignalEventHandlerDeps, SignalReactionMessage } from "./event-handler.types.js";

function withSignalRouteDefaults(cfg: OpenClawConfig): OpenClawConfig {
  const members = Array.isArray(cfg.agents?.members) ? cfg.agents.members : [];
  const bindings = Array.isArray(cfg.bindings) ? cfg.bindings : [];
  const fallbackAgentId =
    (typeof members[0]?.id === "string" ? members[0].id.trim() : "") ||
    (typeof bindings[0]?.agentId === "string" ? bindings[0].agentId.trim() : "") ||
    "main";

  return {
    ...cfg,
    agents: {
      ...cfg.agents,
      defaults: {
        workspace: "/tmp/openclaw-signal",
        ...cfg.agents?.defaults,
      },
      members:
        members.length > 0
          ? members
          : [
              {
                id: fallbackAgentId,
                workspace: "/tmp/openclaw-signal",
                identity: { publicMention: "@bot" },
              },
            ],
    },
    bindings:
      Array.isArray(cfg.bindings) && Object.hasOwn(cfg, "bindings")
        ? cfg.bindings
        : [{ agentId: fallbackAgentId, match: { channel: "signal" } }],
  };
}

export function createBaseSignalEventHandlerDeps(
  overrides: Partial<SignalEventHandlerDeps> = {},
): SignalEventHandlerDeps {
  const cfg = withSignalRouteDefaults(overrides.cfg ?? {});
  return {
    // oxlint-disable-next-line typescript/no-explicit-any
    runtime: { log: () => {}, error: () => {} } as any,
    cfg,
    baseUrl: "http://localhost",
    accountId: "default",
    historyLimit: 5,
    groupHistories: new Map(),
    textLimit: 4000,
    dmPolicy: "open",
    allowFrom: ["*"],
    groupAllowFrom: ["*"],
    groupPolicy: "open",
    reactionMode: "off",
    reactionAllowlist: [],
    mediaMaxBytes: 1024,
    ignoreAttachments: true,
    sendReadReceipts: false,
    readReceiptsViaDaemon: false,
    fetchAttachment: async () => null,
    deliverReplies: async () => {},
    resolveSignalReactionTargets: () => [],
    isSignalReactionMessage: (
      _reaction: SignalReactionMessage | null | undefined,
    ): _reaction is SignalReactionMessage => false,
    shouldEmitSignalReactionNotification: () => false,
    buildSignalReactionSystemEventText: () => "reaction",
    ...overrides,
  };
}

export function createSignalReceiveEvent(envelopeOverrides: Record<string, unknown> = {}) {
  return {
    event: "receive",
    data: JSON.stringify({
      envelope: {
        sourceNumber: "+15550001111",
        sourceName: "Alice",
        timestamp: 1700000000000,
        ...envelopeOverrides,
      },
    }),
  };
}
