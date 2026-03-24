import { describe, expect, it } from "vitest";
import { resolveCollaborationPolicy } from "./policy.js";

describe("resolveCollaborationPolicy", () => {
  it("uses documented defaults when config is absent", () => {
    expect(resolveCollaborationPolicy({})).toEqual({
      groupWakePolicy: "explicit_mention_only",
      defaultSpeakerMode: "single_owner",
      agentToAgentTransport: "internal_action",
      defaultCollaborationVisibility: "internal",
    });
  });

  it("accepts explicit overrides", () => {
    expect(
      resolveCollaborationPolicy({
        collaboration: {
          groupWakePolicy: "open",
          defaultSpeakerMode: "multi_speaker",
          agentToAgentTransport: "public_mention",
          defaultCollaborationVisibility: "public",
        },
      }),
    ).toEqual({
      groupWakePolicy: "open",
      defaultSpeakerMode: "multi_speaker",
      agentToAgentTransport: "public_mention",
      defaultCollaborationVisibility: "public",
    });
  });
});
