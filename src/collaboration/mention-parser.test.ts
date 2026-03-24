import { describe, expect, it } from "vitest";
import { parseCollaborationMentions } from "./mention-parser.js";

const identities = [
  {
    agentId: "product_manager",
    displayName: "产品经理",
    label: "Product Manager",
    publicMention: "@产品经理",
    mentionAliases: ["@产品", "@PM"],
    semanticAliases: ["产品经理", "产品", "PM"],
  },
  {
    agentId: "architect",
    displayName: "架构师",
    label: "Architect",
    publicMention: "@架构师",
    mentionAliases: ["@架构"],
    semanticAliases: ["架构师", "架构", "architect"],
  },
] as const;

describe("parseCollaborationMentions", () => {
  it("splits explicit mentions and semantic references", () => {
    const result = parseCollaborationMentions({
      text: "@产品经理 你叫架构师看看这个方案",
      identities: [...identities],
    });

    expect(result.explicitMentions).toEqual(["product_manager"]);
    expect(result.semanticReferences).toEqual(["architect"]);
  });

  it("accepts native mentions as explicit mentions", () => {
    const result = parseCollaborationMentions({
      text: "你帮我看看这个方案",
      identities: [...identities],
      nativeMentionAgentIds: ["architect"],
    });

    expect(result.explicitMentions).toEqual(["architect"]);
  });

  it("does not treat semantic aliases as explicit mentions", () => {
    const result = parseCollaborationMentions({
      text: "我想让产品经理和架构师一起看一下",
      identities: [...identities],
    });

    expect(result.explicitMentions).toEqual([]);
    expect(result.semanticReferences).toEqual(["product_manager", "architect"]);
  });

  it("does not derive semantic self-reference from explicit @mentions", () => {
    const result = parseCollaborationMentions({
      text: "@产品经理 你好",
      identities: [...identities],
    });

    expect(result.explicitMentions).toEqual(["product_manager"]);
    expect(result.semanticReferences).toEqual([]);
  });
});
