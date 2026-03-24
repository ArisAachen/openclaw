import { describe, expect, it } from "vitest";
import { validateConfigObject } from "./config.js";

describe("config identity collaboration fields", () => {
  it("accepts structured collaboration identity fields", () => {
    const res = validateConfigObject({
      agents: {
        defaults: {
          workspace: "/tmp/openclaw-workspace",
        },
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              label: "Product Manager",
              publicMention: "@产品经理",
              mentionAliases: ["@产品", "@PM"],
              semanticAliases: ["产品", "PM"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(true);
  });

  it("rejects publicMention without @", () => {
    const res = validateConfigObject({
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              publicMention: "产品经理",
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.0.identity.publicMention" &&
            issue.message.includes("must start with @"),
        ),
      ).toBe(true);
    }
  });

  it("rejects mentionAliases without @", () => {
    const res = validateConfigObject({
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              mentionAliases: ["产品"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.0.identity.mentionAliases.0" &&
            issue.message.includes("must start with @"),
        ),
      ).toBe(true);
    }
  });

  it("rejects semanticAliases that start with @", () => {
    const res = validateConfigObject({
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              semanticAliases: ["@产品经理"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.0.identity.semanticAliases.0" &&
            issue.message.includes("must not start with @"),
        ),
      ).toBe(true);
    }
  });

  it("rejects duplicate explicit mention tokens across agents", () => {
    const res = validateConfigObject({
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
              mentionAliases: ["@产品经理"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.1.identity.mentionAliases.0" &&
            issue.message.includes('conflicts with agent "product_manager"'),
        ),
      ).toBe(true);
    }
  });

  it("rejects duplicate semantic tokens across agents", () => {
    const res = validateConfigObject({
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
            },
          },
          {
            id: "architect",
            identity: {
              displayName: "架构师",
              semanticAliases: ["产品经理"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.1.identity.semanticAliases.0" &&
            issue.message.includes('conflicts with agent "product_manager"'),
        ),
      ).toBe(true);
    }
  });

  it("rejects duplicate semantic tokens within the same agent", () => {
    const res = validateConfigObject({
      agents: {
        members: [
          {
            id: "product_manager",
            identity: {
              displayName: "产品经理",
              semanticAliases: ["产品经理"],
            },
          },
        ],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.0.identity.semanticAliases.0" &&
            issue.message.includes('is duplicated within agent "product_manager"'),
        ),
      ).toBe(true);
    }
  });

  it("accepts Mattermost surfaces with default agentId to accountId mapping", () => {
    const res = validateConfigObject({
      agents: {
        defaults: {
          workspace: "/tmp/openclaw-workspace",
        },
        members: [
          {
            id: "product_manager",
            surfaces: {
              mattermost: {
                enabled: true,
              },
            },
          },
        ],
      },
      surfaces: {
        mattermost: {
          accounts: {
            product_manager: {
              botToken: "tok-pm",
              baseUrl: "https://chat.example.com",
            },
          },
        },
      },
    });

    expect(res.ok).toBe(true);
  });

  it("rejects Mattermost surface exposure when the mapped account is missing", () => {
    const res = validateConfigObject({
      agents: {
        defaults: {
          workspace: "/tmp/openclaw-workspace",
        },
        members: [
          {
            id: "product_manager",
            surfaces: {
              mattermost: {
                enabled: true,
              },
            },
          },
        ],
      },
      surfaces: {
        mattermost: {
          accounts: {
            architect: {
              botToken: "tok-arch",
              baseUrl: "https://chat.example.com",
            },
          },
        },
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(
        res.issues.some(
          (issue) =>
            issue.path === "agents.members.0.surfaces.mattermost.enabled" &&
            issue.message.includes("no matching surfaces.mattermost.accounts entry exists"),
        ),
      ).toBe(true);
    }
  });
});
