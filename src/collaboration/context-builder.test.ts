import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { buildCollaborationContext } from "./context-builder.js";
import { parseSurfaceInboundEvent } from "./protocol.js";

describe("buildCollaborationContext", () => {
  it("derives mentions and visible agent mentions from inbound events", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              publicMention: "@产品经理",
              mentionAliases: ["@产品"],
              semanticAliases: ["产品经理", "产品"],
            },
          },
          {
            id: "architect",
            identity: {
              displayName: "架构师",
              publicMention: "@架构师",
              semanticAliases: ["架构师", "架构"],
            },
          },
        ],
      },
    };

    const inbound = parseSurfaceInboundEvent({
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
        text: "@产品经理 你叫架构师看看这个方案",
      },
    });

    const context = buildCollaborationContext({
      cfg,
      inbound,
      currentAgent: "product_manager",
      availableAgentIds: ["product_manager", "architect"],
      groupRecentSpeakers: [
        {
          kind: "user",
          id: "u_123",
          displayName: "Aris",
        },
      ],
    });

    expect(context.explicitMentions).toEqual(["product_manager"]);
    expect(context.semanticReferences).toEqual(["architect"]);
    expect(context.GroupAgentMentions).toEqual([
      {
        agentId: "product_manager",
        publicMention: "@产品经理",
        displayName: "产品经理",
      },
      {
        agentId: "architect",
        publicMention: "@架构师",
        displayName: "架构师",
      },
    ]);
  });

  it("supports overriding parse text for synthetic inbound events", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              publicMention: "@产品经理",
            },
          },
          {
            id: "architect",
            identity: {
              displayName: "架构师",
              publicMention: "@架构师",
              semanticAliases: ["architect"],
            },
          },
        ],
      },
    };

    const inbound = parseSurfaceInboundEvent({
      surface: "mattermost",
      entrypoint: "interaction",
      accountId: "home",
      sessionId: "mattermost:team:proj-alpha:channel:dev",
      interactionKind: "interaction_callback",
      sender: {
        id: "u_123",
        displayName: "Aris",
      },
      message: {
        text: '[Button click: user @Aris selected "architect"]',
      },
    });

    const context = buildCollaborationContext({
      cfg,
      inbound,
      parseText: "",
      currentAgent: "product_manager",
      availableAgentIds: ["product_manager", "architect"],
      nativeMentionAgentIds: ["product_manager"],
    });

    expect(context.explicitMentions).toEqual(["product_manager"]);
    expect(context.semanticReferences).toEqual([]);
  });
});
