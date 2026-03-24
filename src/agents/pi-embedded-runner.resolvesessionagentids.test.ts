import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { resolveSessionAgentIds } from "./agent-scope.js";

describe("resolveSessionAgentIds", () => {
  const cfg = {
    agents: {
      members: [{ id: "main" }, { id: "beta" }],
    },
    entrypoints: {
      gateway_ui: { agentId: "main" },
    },
  } as OpenClawConfig;

  it("throws when agent resolution is ambiguous and no entrypoint is provided", () => {
    expect(() =>
      resolveSessionAgentIds({
        config: cfg,
      }),
    ).toThrow(/Cannot resolve agentId/);
  });

  it("throws when a non-agent session key is ambiguous and no entrypoint is provided", () => {
    expect(() =>
      resolveSessionAgentIds({
        sessionKey: "telegram:slash:123",
        config: cfg,
      }),
    ).toThrow(/Cannot resolve agentId/);
  });

  it("throws for global sessions when no entrypoint is provided", () => {
    expect(() =>
      resolveSessionAgentIds({
        sessionKey: "global",
        config: cfg,
      }),
    ).toThrow(/Cannot resolve agentId/);
  });

  it("uses the entrypoint agent when provided", () => {
    const { defaultAgentId, sessionAgentId } = resolveSessionAgentIds({
      config: cfg,
      entrypoint: "gateway_ui",
    });
    expect(defaultAgentId).toBe("main");
    expect(sessionAgentId).toBe("main");
  });

  it("uses the sole configured agent when the config is unambiguous", () => {
    const { sessionAgentId } = resolveSessionAgentIds({
      config: {
        agents: {
          members: [{ id: "solo" }],
        },
      } as OpenClawConfig,
    });
    expect(sessionAgentId).toBe("solo");
  });

  it("throws when no agents are configured and no entrypoint can resolve the route", () => {
    expect(() =>
      resolveSessionAgentIds({
        config: {} as OpenClawConfig,
      }),
    ).toThrow(/Cannot resolve agentId/);
  });

  it("keeps the agent id for provider-qualified agent sessions", () => {
    const { sessionAgentId } = resolveSessionAgentIds({
      sessionKey: "agent:beta:slack:channel:c1",
      config: cfg,
    });
    expect(sessionAgentId).toBe("beta");
  });

  it("uses the agent id from agent session keys", () => {
    const { sessionAgentId } = resolveSessionAgentIds({
      sessionKey: "agent:main:main",
      config: cfg,
    });
    expect(sessionAgentId).toBe("main");
  });

  it("uses explicit agentId when sessionKey is missing", () => {
    const { sessionAgentId } = resolveSessionAgentIds({
      agentId: "main",
      config: cfg,
    });
    expect(sessionAgentId).toBe("main");
  });

  it("prefers explicit agentId over non-agent session keys", () => {
    const { sessionAgentId } = resolveSessionAgentIds({
      sessionKey: "telegram:slash:123",
      agentId: "main",
      config: cfg,
    });
    expect(sessionAgentId).toBe("main");
  });
});
