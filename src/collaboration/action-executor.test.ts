import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { executeActionPlan } from "./action-executor.js";
import { parseCollaborationContext } from "./protocol.js";

function createContext() {
  return parseCollaborationContext({
    surface: "mattermost",
    entrypoint: "message",
    sessionId: "mattermost:team:proj-alpha",
    interactionKind: "group_message",
    currentAgent: "product_manager",
    availableAgents: ["product_manager", "architect"],
    explicitMentions: ["product_manager"],
    semanticReferences: ["architect"],
  });
}

describe("executeActionPlan", () => {
  it("resolves baseline collaborate defaults", () => {
    const result = executeActionPlan({
      cfg: {},
      context: createContext(),
      plan: {
        type: "collaborate",
        owner: "product_manager",
        targetAgentId: "architect",
      },
    });

    expect(result).toEqual({
      type: "collaborate",
      owner: "product_manager",
      nextOwner: "product_manager",
      targetAgentId: "architect",
      visibility: "internal",
      replyMode: "owner_summary",
      transport: "internal_action",
      shouldInvokeTargetAgent: true,
      shouldEmitReply: true,
      visibleSpeaker: "product_manager",
      publicMentionAgentIds: [],
      preferredDeliveryMode: undefined,
    });
  });

  it("supports public mention collaboration defaults", () => {
    const cfg: OpenClawConfig = {
      collaboration: {
        defaultSpeakerMode: "multi_speaker",
        agentToAgentTransport: "public_mention",
        defaultCollaborationVisibility: "public",
      },
    };

    const result = executeActionPlan({
      cfg,
      context: createContext(),
      plan: {
        type: "collaborate",
        owner: "product_manager",
        targetAgentId: "architect",
      },
    });

    expect(result.replyMode).toBe("target_reply");
    expect(result.transport).toBe("public_mention");
    expect(result.visibleSpeaker).toBe("architect");
    expect(result.publicMentionAgentIds).toEqual(["architect"]);
    expect(result.preferredDeliveryMode).toBe("public_mention");
    expect(result.visibility).toBe("public");
  });

  it("switches nextOwner on handoff", () => {
    const result = executeActionPlan({
      cfg: {},
      context: createContext(),
      plan: {
        type: "handoff",
        owner: "product_manager",
        targetAgentId: "architect",
      },
    });

    expect(result.nextOwner).toBe("architect");
    expect(result.replyMode).toBe("target_reply");
    expect(result.visibleSpeaker).toBe("architect");
    expect(result.shouldInvokeTargetAgent).toBe(true);
  });

  it("normalizes noop to no reply", () => {
    const result = executeActionPlan({
      cfg: {},
      context: createContext(),
      plan: {
        type: "noop",
        owner: "product_manager",
      },
    });

    expect(result.replyMode).toBe("no_reply");
    expect(result.shouldEmitReply).toBe(false);
    expect(result.visibleSpeaker).toBeUndefined();
  });

  it("rejects unavailable target agents", () => {
    expect(() =>
      executeActionPlan({
        cfg: {},
        context: createContext(),
        plan: {
          type: "collaborate",
          owner: "product_manager",
          targetAgentId: "qa",
        },
      }),
    ).toThrow('ActionPlan targetAgentId "qa" must be included in availableAgents.');
  });
});
