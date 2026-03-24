import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadConfig, validateConfigObject } from "./config.js";
import { withTempHomeConfig } from "./test-helpers.js";

describe("multi-agent state validation", () => {
  it("rejects shared agents.members state", async () => {
    const shared = path.join(tmpdir(), "openclaw-shared-state");
    const res = validateConfigObject({
      agents: {
        members: [
          { id: "a", state: shared },
          { id: "b", state: shared },
        ],
      },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.path === "agents.members")).toBe(true);
      expect(res.issues[0]?.message).toContain("Duplicate state");
    }
  });

  it("throws on shared state during loadConfig()", async () => {
    await withTempHomeConfig(
      {
        agents: {
          members: [
            { id: "a", state: "~/.openclaw/agents/state/shared" },
            { id: "b", state: "~/.openclaw/agents/state/shared" },
          ],
        },
        bindings: [{ agentId: "a", match: { channel: "telegram" } }],
      },
      async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        expect(() => loadConfig()).toThrow(/duplicate state/i);
        expect(spy.mock.calls.flat().join(" ")).toMatch(/Duplicate state/i);
        spy.mockRestore();
      },
    );
  });
});
