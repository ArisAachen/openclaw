import { describe, expect, it } from "vitest";
import { normalizeReplyPayloadDirectives } from "./reply-delivery.js";
import { parseReplyDirectives } from "./reply-directives.js";

describe("parseReplyDirectives", () => {
  it("parses and strips action_plan directives", () => {
    const result = parseReplyDirectives(
      '[[action_plan: {"type":"collaborate","owner":"product_manager","targetAgentId":"architect"}]]\n请看一下',
    );

    expect(result.text).toBe("请看一下");
    expect(result.actionPlan).toEqual({
      type: "collaborate",
      owner: "product_manager",
      targetAgentId: "architect",
    });
  });

  it("keeps invalid action_plan directives in text", () => {
    const result = parseReplyDirectives('[[action_plan: {"type":"reply",]]]\nhello');

    expect(result.text).toContain("[[action_plan:");
    expect(result.actionPlan).toBeUndefined();
  });
});

describe("normalizeReplyPayloadDirectives", () => {
  it("injects parsed action plans into channelData.collaboration", () => {
    const result = normalizeReplyPayloadDirectives({
      payload: {
        text: '[[action_plan: {"type":"noop","owner":"product_manager","replyMode":"no_reply"}]]',
      },
      parseMode: "always",
    });

    expect(result.payload.text).toBeUndefined();
    expect(result.payload.channelData).toEqual({
      collaboration: {
        actionPlan: {
          type: "noop",
          owner: "product_manager",
          replyMode: "no_reply",
        },
      },
    });
  });

  it("does not parse action plans during auto directive parsing for block replies", () => {
    const result = normalizeReplyPayloadDirectives({
      payload: {
        text: '[[action_plan: {"type":"reply","owner":"product_manager"}]] hello',
      },
      parseMode: "auto",
    });

    expect(result.payload.text).toContain("[[action_plan:");
    expect(result.payload.channelData).toBeUndefined();
  });
});
