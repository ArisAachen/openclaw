import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { parseCollaborationContext } from "./protocol.js";
import { routeCollaboration } from "./router.js";

function createContext(overrides: Partial<ReturnType<typeof parseCollaborationContext>> = {}) {
  return parseCollaborationContext({
    surface: "mattermost",
    entrypoint: "message",
    sessionId: "mattermost:team:proj-alpha",
    interactionKind: "group_message",
    currentAgent: "product_manager",
    availableAgents: ["product_manager", "architect"],
    explicitMentions: [],
    semanticReferences: [],
    ...overrides,
  });
}

describe("routeCollaboration", () => {
  it("requires explicit mention under explicit_mention_only", () => {
    const cfg: OpenClawConfig = {
      collaboration: {
        groupWakePolicy: "explicit_mention_only",
      },
    };

    const result = routeCollaboration({
      cfg,
      context: createContext({
        explicitMentions: ["product_manager"],
        semanticReferences: ["architect"],
      }),
    });

    expect(result.shouldHandle).toBe(true);
    expect(result.wakeReason).toBe("explicit_mention");
    expect(result.suggestedCollaborators).toEqual(["architect"]);
  });

  it("does not wake on semantic reference alone under explicit_mention_only", () => {
    const result = routeCollaboration({
      cfg: {},
      context: createContext({
        semanticReferences: ["architect"],
      }),
    });

    expect(result.shouldHandle).toBe(false);
    expect(result.wakeReason).toBe("not_woken");
    expect(result.suggestedCollaborators).toEqual(["architect"]);
  });

  it("allows active owner continuation when configured", () => {
    const cfg: OpenClawConfig = {
      collaboration: {
        groupWakePolicy: "current_owner_or_explicit_mention",
      },
    };

    const result = routeCollaboration({
      cfg,
      context: createContext(),
      hasActiveOwner: true,
    });

    expect(result.shouldHandle).toBe(true);
    expect(result.wakeReason).toBe("owner_continuation");
  });

  it("keeps open group policy permissive", () => {
    const cfg: OpenClawConfig = {
      collaboration: {
        groupWakePolicy: "open",
      },
    };

    const result = routeCollaboration({
      cfg,
      context: createContext({
        semanticReferences: ["architect"],
      }),
    });

    expect(result.shouldHandle).toBe(true);
    expect(result.wakeReason).toBe("open_group");
  });

  it("always handles direct contexts", () => {
    const result = routeCollaboration({
      cfg: {},
      context: createContext({
        interactionKind: "dm_message",
      }),
    });

    expect(result.shouldHandle).toBe(true);
    expect(result.wakeReason).toBe("direct_context");
  });
});
