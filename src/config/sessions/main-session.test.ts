import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config.js";
import { resolveMainSessionKey } from "./main-session.js";

describe("resolveMainSessionKey", () => {
  it("uses the sole configured agent when agents.members is unambiguous", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [{ id: "ops" }],
      },
      session: {
        mainKey: "work",
      },
    };

    expect(resolveMainSessionKey(cfg)).toBe("agent:ops:work");
  });

  it("uses the unique configured entrypoint agent when members are absent", () => {
    const cfg: OpenClawConfig = {
      entrypoints: {
        gateway_ui: { agentId: "home" },
        telegram: { agentId: "home" },
      },
    };

    expect(resolveMainSessionKey(cfg)).toBe("agent:home:main");
  });

  it("returns global when session scope is global", () => {
    const cfg: OpenClawConfig = {
      session: {
        scope: "global",
      },
    };

    expect(resolveMainSessionKey(cfg)).toBe("global");
  });

  it("throws when no agents or entrypoints can resolve a main session owner", () => {
    expect(() => resolveMainSessionKey({})).toThrow(/Cannot resolve main session agentId/);
  });

  it("throws when multiple entrypoints point at different agents", () => {
    const cfg: OpenClawConfig = {
      entrypoints: {
        gateway_ui: { agentId: "home" },
        heartbeat: { agentId: "ops" },
      },
    };

    expect(() => resolveMainSessionKey(cfg)).toThrow(/Cannot resolve main session agentId/);
  });
});
