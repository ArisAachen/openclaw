import { describe, expect, it } from "vitest";
import { executeActionPlan } from "./action-executor.js";
import { buildSurfaceDeliveryPlan } from "./delivery-plan-builder.js";
import { parseCollaborationContext } from "./protocol.js";

function createContext(overrides: Partial<ReturnType<typeof parseCollaborationContext>> = {}) {
  return parseCollaborationContext({
    surface: "mattermost",
    entrypoint: "message",
    sessionId: "mattermost:team:proj-alpha",
    threadId: "thread-42",
    interactionKind: "thread_message",
    currentAgent: "product_manager",
    availableAgents: ["product_manager", "architect"],
    explicitMentions: ["product_manager"],
    semanticReferences: ["architect"],
    ...overrides,
  });
}

describe("buildSurfaceDeliveryPlan", () => {
  it("builds thread replies for thread contexts", () => {
    const execution = executeActionPlan({
      cfg: {},
      context: createContext(),
      plan: {
        type: "collaborate",
        owner: "product_manager",
        targetAgentId: "architect",
      },
    });

    const result = buildSurfaceDeliveryPlan({
      context: createContext(),
      execution,
      text: "我先和架构师确认一下，稍后给你结论。",
    });

    expect(result).toEqual({
      deliverAs: "thread_reply",
      visibleSpeaker: "product_manager",
      text: "我先和架构师确认一下，稍后给你结论。",
      targetThreadId: "thread-42",
    });
  });

  it("builds public mention delivery when executor requests it", () => {
    const context = createContext({
      threadId: null,
      interactionKind: "group_message",
    });
    const execution = executeActionPlan({
      cfg: {
        collaboration: {
          defaultSpeakerMode: "multi_speaker",
          agentToAgentTransport: "public_mention",
          defaultCollaborationVisibility: "public",
        },
      },
      context,
      plan: {
        type: "collaborate",
        owner: "product_manager",
        targetAgentId: "architect",
      },
    });

    const result = buildSurfaceDeliveryPlan({
      context,
      execution,
      text: "@架构师 请一起看看这个方案。",
    });

    expect(result).toEqual({
      deliverAs: "public_mention",
      visibleSpeaker: "architect",
      text: "@架构师 请一起看看这个方案。",
      publicMentions: ["architect"],
    });
  });

  it("uses interaction response for slash-command flows", () => {
    const context = createContext({
      threadId: null,
      entrypoint: "slash_command",
      interactionKind: "slash_command",
    });
    const execution = executeActionPlan({
      cfg: {},
      context,
      plan: {
        type: "reply",
        owner: "product_manager",
      },
    });

    const result = buildSurfaceDeliveryPlan({
      context,
      execution,
      text: "命令已收到。",
    });

    expect(result).toEqual({
      deliverAs: "interaction_response",
      visibleSpeaker: "product_manager",
      text: "命令已收到。",
    });
  });

  it("returns no_output for noop executions", () => {
    const execution = executeActionPlan({
      cfg: {},
      context: createContext(),
      plan: {
        type: "noop",
        owner: "product_manager",
      },
    });

    expect(
      buildSurfaceDeliveryPlan({
        context: createContext(),
        execution,
      }),
    ).toEqual({
      deliverAs: "no_output",
    });
  });
});
