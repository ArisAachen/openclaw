import type { OpenClawConfig } from "openclaw/plugin-sdk/mattermost";
import { describe, expect, it } from "vitest";
import { buildMattermostCollaborationFields } from "./collaboration.js";

describe("buildMattermostCollaborationFields", () => {
  it("builds inbound and collaboration context for group messages", () => {
    const cfg: OpenClawConfig = {
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              publicMention: "@产品经理",
              mentionAliases: ["@产品"],
            },
          },
          {
            id: "architect",
            identity: {
              displayName: "架构师",
              publicMention: "@架构师",
              semanticAliases: ["架构", "architect"],
            },
          },
        ],
      },
      bindings: [
        {
          agentId: "product_manager",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
        {
          agentId: "architect",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
      ],
    };

    const result = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "@产品经理 请架构师看一下",
      channelId: "chan-1",
      postId: "post-1",
      teamId: "team-1",
    });

    expect(result.SurfaceInboundEvent).toMatchObject({
      surface: "mattermost",
      entrypoint: "message",
      sessionId: "mattermost:team:team-1:channel:chan-1",
      interactionKind: "group_message",
    });
    expect(result.CollaborationContext.currentAgent).toBe("product_manager");
    expect(result.CollaborationContext.availableAgents).toEqual(["product_manager", "architect"]);
    expect(result.CollaborationContext.explicitMentions).toEqual(["product_manager"]);
    expect(result.CollaborationContext.semanticReferences).toEqual(["architect"]);
  });

  it("marks real thread replies as thread_message", () => {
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
      bindings: [
        {
          agentId: "product_manager",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
        {
          agentId: "architect",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
      ],
    };

    const result = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "@产品经理 architect 继续跟进",
      channelId: "chan-1",
      postId: "post-2",
      teamId: "team-1",
      threadRootId: "root-1",
    });

    expect(result.SurfaceInboundEvent).toMatchObject({
      sessionId: "mattermost:team:team-1:channel:chan-1:thread:root-1",
      threadId: "root-1",
      interactionKind: "thread_message",
    });
    expect(result.CollaborationContext.explicitMentions).toEqual(["product_manager"]);
    expect(result.CollaborationContext.semanticReferences).toEqual(["architect"]);
  });

  it("supports native mentions without re-parsing synthetic interaction text", () => {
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

    const result = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: '[Button click: user @Aris selected "architect"]',
      parseText: "",
      channelId: "chan-1",
      postId: "post-1",
      teamId: "team-1",
      entrypoint: "interaction",
      nativeMentionAgentIds: ["product_manager"],
    });

    expect(result.SurfaceInboundEvent.sessionId).toBe("mattermost:team:team-1:channel:chan-1");
    expect(result.SurfaceInboundEvent.threadId).toBeNull();
    expect(result.SurfaceInboundEvent.interactionKind).toBe("interaction_callback");
    expect(result.CollaborationContext.explicitMentions).toEqual(["product_manager"]);
    expect(result.CollaborationContext.semanticReferences).toEqual([]);
  });

  it("builds slash-command collaboration context without fabricating thread state", () => {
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
      bindings: [
        {
          agentId: "product_manager",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
        {
          agentId: "architect",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
      ],
    };

    const result = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "/oc architect 帮我看看",
      channelId: "chan-1",
      postId: "post-1",
      teamId: "team-1",
      entrypoint: "slash_command",
      nativeMentionAgentIds: ["product_manager"],
    });

    expect(result.SurfaceInboundEvent).toMatchObject({
      entrypoint: "slash_command",
      sessionId: "mattermost:team:team-1:channel:chan-1",
      threadId: null,
      interactionKind: "slash_command",
    });
    expect(result.CollaborationContext.explicitMentions).toEqual(["product_manager"]);
    expect(result.CollaborationContext.semanticReferences).toEqual(["architect"]);
  });

  it("limits available agents to the current route-visible set", () => {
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
          {
            id: "qa_engineer",
            identity: {
              displayName: "测试",
              publicMention: "@测试",
              semanticAliases: ["qa"],
            },
          },
        ],
      },
      bindings: [
        {
          agentId: "product_manager",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
        {
          agentId: "architect",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
        {
          agentId: "qa_engineer",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-2",
          },
        },
      ],
    };

    const result = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "@产品经理 architect qa",
      channelId: "chan-1",
      postId: "post-1",
      teamId: "team-1",
    });

    expect(result.CollaborationContext.availableAgents).toEqual(["product_manager", "architect"]);
    expect(result.CollaborationContext.explicitMentions).toEqual(["product_manager"]);
    expect(result.CollaborationContext.semanticReferences).toEqual(["architect"]);
  });

  it("keeps channel sessions isolated when the same bot account is reused", () => {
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
        ],
      },
      bindings: [
        {
          agentId: "product_manager",
          match: {
            channel: "mattermost",
            accountId: "home",
            teamId: "team-1",
          },
        },
      ],
    };

    const alpha = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "@产品经理 先看 alpha",
      channelId: "chan-alpha",
      postId: "post-1",
      teamId: "team-1",
    });
    const beta = buildMattermostCollaborationFields({
      cfg,
      currentAgent: "product_manager",
      accountId: "home",
      kind: "channel",
      senderId: "u_123",
      senderDisplayName: "Aris",
      text: "@产品经理 再看 beta",
      channelId: "chan-beta",
      postId: "post-2",
      teamId: "team-1",
    });

    expect(alpha.SurfaceInboundEvent.sessionId).toBe("mattermost:team:team-1:channel:chan-alpha");
    expect(beta.SurfaceInboundEvent.sessionId).toBe("mattermost:team:team-1:channel:chan-beta");
    expect(alpha.SurfaceInboundEvent.sessionId).not.toBe(beta.SurfaceInboundEvent.sessionId);
  });
});
