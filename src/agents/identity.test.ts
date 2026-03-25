import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import {
  resolveAckReaction,
  resolveIdentityDisplayName,
  resolveIdentityMentionAliases,
  resolveIdentityName,
  resolveIdentityPublicMention,
  resolveIdentitySemanticAliases,
} from "./identity.js";

describe("resolveAckReaction", () => {
  it("prefers account-level overrides", () => {
    const cfg: OpenClawConfig = {
      messages: { ackReaction: "👀" },
      agents: { members: [{ id: "main", identity: { emoji: "✅" } }] },
      channels: {
        slack: {
          ackReaction: "eyes",
          accounts: {
            acct1: { ackReaction: " party_parrot " },
          },
        },
      },
    };

    expect(resolveAckReaction(cfg, "main", { channel: "slack", accountId: "acct1" })).toBe(
      "party_parrot",
    );
  });

  it("falls back to channel-level overrides", () => {
    const cfg: OpenClawConfig = {
      messages: { ackReaction: "👀" },
      agents: { members: [{ id: "main", identity: { emoji: "✅" } }] },
      channels: {
        slack: {
          ackReaction: "eyes",
          accounts: {
            acct1: { ackReaction: "party_parrot" },
          },
        },
      },
    };

    expect(resolveAckReaction(cfg, "main", { channel: "slack", accountId: "missing" })).toBe(
      "eyes",
    );
  });

  it("uses the global ackReaction when channel overrides are missing", () => {
    const cfg: OpenClawConfig = {
      messages: { ackReaction: "✅" },
      agents: { members: [{ id: "main", identity: { emoji: "😺" } }] },
    };

    expect(resolveAckReaction(cfg, "main", { channel: "discord" })).toBe("✅");
  });

  it("falls back to the agent identity emoji when global config is unset", () => {
    const cfg: OpenClawConfig = {
      agents: { members: [{ id: "main", identity: { emoji: "🔥" } }] },
    };

    expect(resolveAckReaction(cfg, "main", { channel: "discord" })).toBe("🔥");
  });

  it("returns the default emoji when no config is present", () => {
    const cfg: OpenClawConfig = {};

    expect(resolveAckReaction(cfg, "main")).toBe("👀");
  });

  it("allows empty strings to disable reactions", () => {
    const cfg: OpenClawConfig = {
      messages: { ackReaction: "👀" },
      channels: {
        telegram: {
          ackReaction: "",
        },
      },
    };

    expect(resolveAckReaction(cfg, "main", { channel: "telegram" })).toBe("");
  });
});

describe("structured identity helpers", () => {
  const cfg: OpenClawConfig = {
    agents: {
      members: [
        {
          id: "main",
          identity: {
            name: "Legacy Name",
            displayName: "Display Name",
            publicMention: "@主代理",
            mentionAliases: ["@主", "@main"],
            semanticAliases: ["主代理", "main"],
          },
        },
      ],
    },
  };

  it("prefers displayName over legacy name", () => {
    expect(resolveIdentityDisplayName(cfg, "main")).toBe("Display Name");
    expect(resolveIdentityName(cfg, "main")).toBe("Display Name");
  });

  it("resolves structured mention fields", () => {
    expect(resolveIdentityPublicMention(cfg, "main")).toBe("@主代理");
    expect(resolveIdentityMentionAliases(cfg, "main")).toEqual(["@主", "@main"]);
    expect(resolveIdentitySemanticAliases(cfg, "main")).toEqual(["主代理", "main"]);
  });

  it("falls back to legacy name when displayName is absent", () => {
    const legacyCfg: OpenClawConfig = {
      agents: {
        members: [{ id: "main", identity: { name: "Legacy Only" } }],
      },
    };

    expect(resolveIdentityDisplayName(legacyCfg, "main")).toBe("Legacy Only");
  });
});
