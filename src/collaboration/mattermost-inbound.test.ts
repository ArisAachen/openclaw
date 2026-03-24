import { describe, expect, it } from "vitest";
import {
  buildMattermostSurfaceInboundEvent,
  buildMattermostSurfaceSessionId,
  resolveMattermostInteractionKind,
} from "./mattermost-inbound.js";

describe("buildMattermostSurfaceSessionId", () => {
  it("builds direct-message session ids", () => {
    expect(
      buildMattermostSurfaceSessionId({
        kind: "direct",
        senderId: "user-1",
        channelId: "chan-1",
      }),
    ).toBe("mattermost:direct:user-1");
  });

  it("builds threaded channel session ids", () => {
    expect(
      buildMattermostSurfaceSessionId({
        kind: "channel",
        senderId: "user-1",
        channelId: "chan-1",
        teamId: "team-1",
        threadRootId: "root-1",
      }),
    ).toBe("mattermost:team:team-1:channel:chan-1:thread:root-1");
  });
});

describe("resolveMattermostInteractionKind", () => {
  it("maps direct posts to dm_message", () => {
    expect(
      resolveMattermostInteractionKind({
        kind: "direct",
      }),
    ).toBe("dm_message");
  });

  it("maps threaded posts to thread_message", () => {
    expect(
      resolveMattermostInteractionKind({
        kind: "channel",
        threadRootId: "root-1",
      }),
    ).toBe("thread_message");
  });

  it("keeps slash commands and interaction callbacks explicit", () => {
    expect(
      resolveMattermostInteractionKind({
        kind: "channel",
        entrypoint: "slash_command",
      }),
    ).toBe("slash_command");
    expect(
      resolveMattermostInteractionKind({
        kind: "channel",
        entrypoint: "interaction",
      }),
    ).toBe("interaction_callback");
  });
});

describe("buildMattermostSurfaceInboundEvent", () => {
  it("normalizes threaded channel posts", () => {
    expect(
      buildMattermostSurfaceInboundEvent({
        accountId: "product_manager",
        kind: "channel",
        senderId: "user-1",
        senderDisplayName: "Aris",
        text: "请帮我看看这个方案",
        channelId: "chan-1",
        teamId: "team-1",
        postId: "post-1",
        threadRootId: "root-1",
      }),
    ).toEqual({
      surface: "mattermost",
      entrypoint: "message",
      accountId: "product_manager",
      sessionId: "mattermost:team:team-1:channel:chan-1:thread:root-1",
      threadId: "root-1",
      interactionKind: "thread_message",
      sender: {
        id: "user-1",
        displayName: "Aris",
      },
      message: {
        text: "请帮我看看这个方案",
      },
    });
  });

  it("normalizes direct messages", () => {
    expect(
      buildMattermostSurfaceInboundEvent({
        accountId: "product_manager",
        kind: "direct",
        senderId: "user-1",
        senderDisplayName: "Aris",
        text: "你好",
        channelId: "chan-1",
        postId: "post-1",
      }),
    ).toEqual({
      surface: "mattermost",
      entrypoint: "message",
      accountId: "product_manager",
      sessionId: "mattermost:direct:user-1",
      threadId: null,
      interactionKind: "dm_message",
      sender: {
        id: "user-1",
        displayName: "Aris",
      },
      message: {
        text: "你好",
      },
    });
  });

  it("normalizes slash commands with structured command payload", () => {
    expect(
      buildMattermostSurfaceInboundEvent({
        accountId: "product_manager",
        kind: "channel",
        senderId: "user-1",
        senderDisplayName: "Aris",
        text: "/oc models",
        channelId: "chan-1",
        teamId: "team-1",
        postId: "post-1",
        entrypoint: "slash_command",
        command: {
          name: "oc",
          raw: "/oc models",
          args: ["models"],
        },
      }),
    ).toEqual({
      surface: "mattermost",
      entrypoint: "slash_command",
      accountId: "product_manager",
      sessionId: "mattermost:team:team-1:channel:chan-1",
      threadId: null,
      interactionKind: "slash_command",
      sender: {
        id: "user-1",
        displayName: "Aris",
      },
      message: {
        text: "/oc models",
        command: {
          name: "oc",
          raw: "/oc models",
          args: ["models"],
        },
      },
    });
  });

  it("normalizes interaction callbacks", () => {
    expect(
      buildMattermostSurfaceInboundEvent({
        accountId: "product_manager",
        kind: "channel",
        senderId: "user-1",
        senderDisplayName: "Aris",
        text: "[interaction] model select",
        channelId: "chan-1",
        teamId: "team-1",
        postId: "post-1",
        entrypoint: "interaction",
      }),
    ).toMatchObject({
      surface: "mattermost",
      entrypoint: "interaction",
      interactionKind: "interaction_callback",
      sessionId: "mattermost:team:team-1:channel:chan-1",
    });
  });
});
