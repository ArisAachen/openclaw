import { describe, expect, it } from "vitest";
import { applySessionDefaults } from "./defaults.js";
import type { OpenClawConfig } from "./types.js";

describe("applySessionDefaults", () => {
  it("preserves and normalizes session.mainKey instead of forcing main", () => {
    const cfg: OpenClawConfig = {
      session: {
        mainKey: " Work ",
      },
    };

    expect(applySessionDefaults(cfg)).toEqual({
      session: {
        mainKey: "work",
      },
    });
  });

  it("drops empty session.mainKey values", () => {
    const cfg: OpenClawConfig = {
      session: {
        mainKey: "   ",
        scope: "global",
      },
    };

    expect(applySessionDefaults(cfg)).toEqual({
      session: {
        scope: "global",
      },
    });
  });

  it("keeps explicit session.mainKey unchanged when already normalized", () => {
    const cfg: OpenClawConfig = {
      session: {
        mainKey: "work",
      },
    };

    const next = applySessionDefaults(cfg);

    expect(next.session?.mainKey).toBe("work");
    expect(next).toEqual(cfg);
  });
});
