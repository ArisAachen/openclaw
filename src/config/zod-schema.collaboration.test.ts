import { describe, expect, it } from "vitest";
import { OpenClawSchema } from "./zod-schema.js";

describe("collaboration config schema", () => {
  it("accepts the documented baseline values", () => {
    const result = OpenClawSchema.safeParse({
      collaboration: {
        groupWakePolicy: "explicit_mention_only",
        defaultSpeakerMode: "single_owner",
        agentToAgentTransport: "internal_action",
        defaultCollaborationVisibility: "internal",
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects unsupported enum values", () => {
    const result = OpenClawSchema.safeParse({
      collaboration: {
        groupWakePolicy: "implicit",
      },
    });

    expect(result.success).toBe(false);
  });
});
