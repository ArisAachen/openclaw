import { describe, expect, it } from "vitest";
import {
  ActionPlanSchema,
  CollaborationContextSchema,
  SurfaceDeliveryPlanSchema,
  SurfaceInboundEventSchema,
} from "./protocol.js";

describe("SurfaceInboundEventSchema", () => {
  it("accepts a valid inbound event", () => {
    const result = SurfaceInboundEventSchema.parse({
      surface: "mattermost",
      entrypoint: "message",
      accountId: "home",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      threadId: "thread-42",
      interactionKind: "group_message",
      sender: {
        id: "u_123",
        displayName: "Aris",
      },
      message: {
        text: "@product_manager please review this",
      },
    });

    expect(result.accountId).toBe("home");
  });

  it("rejects derived collaboration fields on inbound input", () => {
    const result = SurfaceInboundEventSchema.safeParse({
      surface: "mattermost",
      entrypoint: "message",
      accountId: "home",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      interactionKind: "group_message",
      sender: {
        id: "u_123",
        displayName: "Aris",
      },
      message: {
        text: "hello",
      },
      currentAgent: "product_manager",
    });

    expect(result.success).toBe(false);
  });

  it("requires at least one inbound payload channel", () => {
    const result = SurfaceInboundEventSchema.safeParse({
      surface: "mattermost",
      entrypoint: "message",
      accountId: "home",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      interactionKind: "group_message",
      sender: {
        id: "u_123",
        displayName: "Aris",
      },
      message: {
        text: "   ",
      },
    });

    expect(result.success).toBe(false);
  });
});

describe("CollaborationContextSchema", () => {
  it("accepts a valid collaboration context", () => {
    const result = CollaborationContextSchema.parse({
      surface: "mattermost",
      entrypoint: "message",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      threadId: "thread-42",
      interactionKind: "group_message",
      currentAgent: "product_manager",
      availableAgents: ["product_manager", "architect"],
      explicitMentions: ["product_manager"],
      semanticReferences: ["architect"],
      GroupAgentMentions: [
        {
          agentId: "architect",
          publicMention: "@architect",
          displayName: "Architect",
        },
      ],
      GroupRecentSpeakers: [
        {
          kind: "user",
          id: "u_123",
          displayName: "Aris",
        },
        {
          kind: "agent",
          agentId: "product_manager",
          displayName: "Product Manager",
        },
      ],
    });

    expect(result.currentAgent).toBe("product_manager");
  });

  it("requires currentAgent to be visible", () => {
    const result = CollaborationContextSchema.safeParse({
      surface: "mattermost",
      entrypoint: "message",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      interactionKind: "group_message",
      currentAgent: "product_manager",
      availableAgents: ["architect"],
      explicitMentions: [],
      semanticReferences: [],
    });

    expect(result.success).toBe(false);
  });

  it("requires explicitMentions to stay inside availableAgents", () => {
    const result = CollaborationContextSchema.safeParse({
      surface: "mattermost",
      entrypoint: "message",
      sessionId: "mattermost:team:proj-alpha:thread-42",
      interactionKind: "group_message",
      currentAgent: "product_manager",
      availableAgents: ["product_manager"],
      explicitMentions: ["architect"],
      semanticReferences: [],
    });

    expect(result.success).toBe(false);
  });
});

describe("ActionPlanSchema", () => {
  it("accepts a collaborate action with a target", () => {
    const result = ActionPlanSchema.parse({
      type: "collaborate",
      owner: "product_manager",
      targetAgentId: "architect",
      visibility: "internal",
      replyMode: "owner_summary",
    });

    expect(result.targetAgentId).toBe("architect");
  });

  it("requires targetAgentId for collaborate and handoff", () => {
    const collaborate = ActionPlanSchema.safeParse({
      type: "collaborate",
      owner: "product_manager",
    });
    const handoff = ActionPlanSchema.safeParse({
      type: "handoff",
      owner: "product_manager",
    });

    expect(collaborate.success).toBe(false);
    expect(handoff.success).toBe(false);
  });

  it("restricts noop replyMode to no_reply", () => {
    const result = ActionPlanSchema.safeParse({
      type: "noop",
      owner: "product_manager",
      replyMode: "owner_summary",
    });

    expect(result.success).toBe(false);
  });
});

describe("SurfaceDeliveryPlanSchema", () => {
  it("accepts no_output without speaker or text", () => {
    const result = SurfaceDeliveryPlanSchema.parse({
      deliverAs: "no_output",
    });

    expect(result.deliverAs).toBe("no_output");
  });

  it("requires visibleSpeaker and text when output is emitted", () => {
    const result = SurfaceDeliveryPlanSchema.safeParse({
      deliverAs: "thread_reply",
      targetThreadId: "thread-42",
    });

    expect(result.success).toBe(false);
  });
});
