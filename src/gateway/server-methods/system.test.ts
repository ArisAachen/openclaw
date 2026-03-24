import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveEntrypointMainSessionKeyFromConfig = vi.hoisted(() =>
  vi.fn((entrypoint: string) => `agent:${entrypoint === "cron" ? "ops" : "main"}:main`),
);
const enqueueSystemEvent = vi.hoisted(() => vi.fn());
const isSystemEventContextChanged = vi.hoisted(() => vi.fn(() => false));
const updateSystemPresence = vi.hoisted(() =>
  vi.fn(() => ({
    next: {
      host: "node-1",
      ip: "10.0.0.8",
      version: "1.0.0",
      mode: "desktop",
      reason: "manual",
    },
    changedKeys: ["host", "ip"],
    key: "presence:node-1",
  })),
);
const broadcastPresenceSnapshot = vi.hoisted(() => vi.fn());

vi.mock("../../config/sessions.js", () => ({
  resolveEntrypointMainSessionKeyFromConfig,
}));

vi.mock("../../infra/system-events.js", () => ({
  enqueueSystemEvent,
  isSystemEventContextChanged,
}));

vi.mock("../../infra/system-presence.js", () => ({
  listSystemPresence: vi.fn(() => []),
  updateSystemPresence,
}));

vi.mock("../server/presence-events.js", () => ({
  broadcastPresenceSnapshot,
}));

import { systemHandlers } from "./system.js";

function createHandlerContext() {
  return {
    broadcast: vi.fn(),
    incrementPresenceVersion: () => 1,
    getHealthVersion: () => 1,
  } as never;
}

describe("systemHandlers.system-event", () => {
  beforeEach(() => {
    resolveEntrypointMainSessionKeyFromConfig.mockClear();
    enqueueSystemEvent.mockClear();
    isSystemEventContextChanged.mockClear();
    updateSystemPresence.mockClear();
    broadcastPresenceSnapshot.mockClear();
  });

  it("queues generic system events on the cron entrypoint main session", async () => {
    const respond = vi.fn();

    await systemHandlers["system-event"]({
      req: {} as never,
      params: { text: "note from test" } as never,
      respond: respond as never,
      context: createHandlerContext(),
      client: null,
      isWebchatConnect: () => false,
    });

    expect(resolveEntrypointMainSessionKeyFromConfig).toHaveBeenCalledWith("cron");
    expect(enqueueSystemEvent).toHaveBeenCalledWith("note from test", {
      sessionKey: "agent:ops:main",
    });
    expect(respond).toHaveBeenCalledWith(true, { ok: true }, undefined);
    expect(broadcastPresenceSnapshot).toHaveBeenCalledTimes(1);
  });

  it("queues node presence deltas on the cron entrypoint main session", async () => {
    const respond = vi.fn();

    await systemHandlers["system-event"]({
      req: {} as never,
      params: {
        text: "Node: Mac Studio",
        host: "node-1",
        ip: "10.0.0.8",
      } as never,
      respond: respond as never,
      context: createHandlerContext(),
      client: null,
      isWebchatConnect: () => false,
    });

    expect(resolveEntrypointMainSessionKeyFromConfig).toHaveBeenCalledWith("cron");
    expect(enqueueSystemEvent).toHaveBeenCalledWith("Node: node-1 (10.0.0.8)", {
      sessionKey: "agent:ops:main",
      contextKey: "presence:node-1",
    });
    expect(respond).toHaveBeenCalledWith(true, { ok: true }, undefined);
  });
});
