import { describe, expect, it } from "vitest";
import type { CoreConfig } from "./core-bridge.js";
import { resolveVoiceCallAgentId } from "./response-generator.js";

describe("resolveVoiceCallAgentId", () => {
  it("uses entrypoints.voice_call.agentId when configured", () => {
    const cfg: CoreConfig = {
      agents: { members: [{ id: "alpha" }, { id: "beta" }] },
      entrypoints: { voice_call: { agentId: "beta" } },
    };

    expect(resolveVoiceCallAgentId(cfg)).toBe("beta");
  });

  it("uses the sole configured agent when unambiguous", () => {
    const cfg: CoreConfig = {
      agents: { members: [{ id: "solo" }] },
    };

    expect(resolveVoiceCallAgentId(cfg)).toBe("solo");
  });

  it("uses built-in main when no agents are configured", () => {
    expect(resolveVoiceCallAgentId({})).toBe("main");
  });

  it("throws when multiple agents are configured without a voice-call entrypoint", () => {
    const cfg: CoreConfig = {
      agents: { members: [{ id: "alpha" }, { id: "beta" }] },
    };

    expect(() => resolveVoiceCallAgentId(cfg)).toThrow("Missing entrypoints.voice_call.agentId.");
  });

  it("throws when entrypoints.voice_call.agentId references an unknown agent", () => {
    const cfg: CoreConfig = {
      agents: { members: [{ id: "alpha" }, { id: "beta" }] },
      entrypoints: { voice_call: { agentId: "gamma" } },
    };

    expect(() => resolveVoiceCallAgentId(cfg)).toThrow(
      'entrypoints.voice_call.agentId "gamma" must reference a configured agent.',
    );
  });
});
