import { describe, expect, it } from "vitest";
import { listAgentWorkspaceDirs } from "./workspace-dirs.js";

describe("listAgentWorkspaceDirs", () => {
  it("returns configured workspace dirs for agents.members", () => {
    expect(
      listAgentWorkspaceDirs({
        agents: {
          members: [
            { id: "home", workspace: "/tmp/home-workspace" },
            { id: "ops", workspace: "/tmp/ops-workspace" },
          ],
        },
      }),
    ).toEqual(["/tmp/home-workspace", "/tmp/ops-workspace"]);
  });

  it("returns an empty list when no agent is configured", () => {
    expect(listAgentWorkspaceDirs({})).toEqual([]);
  });
});
