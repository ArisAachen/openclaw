import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { listCollaborationIdentities, resolveCollaborationIdentity } from "./identity-registry.js";

describe("resolveCollaborationIdentity", () => {
  it("uses structured identity fields and deduplicates aliases", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              label: "Product Manager",
              publicMention: "@产品经理",
              mentionAliases: ["@产品", "@PM", "@产品"],
              semanticAliases: ["产品经理", "PM", "PM"],
            },
          },
        ],
      },
    };

    expect(resolveCollaborationIdentity(cfg, "product_manager")).toEqual({
      agentId: "product_manager",
      displayName: "产品经理",
      label: "Product Manager",
      publicMention: "@产品经理",
      mentionAliases: ["@产品", "@PM"],
      semanticAliases: ["产品经理", "PM"],
    });
  });

  it("falls back to legacy identity.name for displayName", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          {
            id: "main",
            identity: {
              name: "旧名称",
            },
          },
        ],
      },
    };

    expect(resolveCollaborationIdentity(cfg, "main").displayName).toBe("旧名称");
  });
});

describe("listCollaborationIdentities", () => {
  it("keeps available agent order and filters duplicates", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          { id: "home", identity: { displayName: "Home" } },
          { id: "ops", identity: { displayName: "Ops" } },
        ],
      },
    };

    expect(
      listCollaborationIdentities({
        cfg,
        availableAgentIds: ["ops", "home", "ops"],
      }).map((entry) => entry.agentId),
    ).toEqual(["ops", "home"]);
  });
});
