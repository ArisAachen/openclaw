import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { OpenClawConfig } from "openclaw/plugin-sdk/mattermost";
import { describe, expect, it, vi } from "vitest";
import { deliverMattermostReplyPayload } from "./reply-delivery.js";

describe("deliverMattermostReplyPayload", () => {
  it("passes agent-scoped mediaLocalRoots when sending media paths", async () => {
    const previousStateDir = process.env.OPENCLAW_STATE_DIR;
    const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), "openclaw-mm-state-"));
    process.env.OPENCLAW_STATE_DIR = stateDir;

    try {
      const sendMessage = vi.fn(async () => undefined);
      const core = {
        channel: {
          text: {
            convertMarkdownTables: vi.fn((text: string) => text),
            resolveMarkdownTableMode: vi.fn(() => "off"),
            resolveTextChunkLimit: vi.fn(
              (_cfg: unknown, _channel: string, _accountId: string) => 4000,
            ),
            resolveChunkMode: vi.fn(() => "length"),
            chunkMarkdownTextWithMode: vi.fn((text: string) => [text]),
          },
        },
      } as any;

      const agentId = "agent-1";
      const mediaUrl = `file://${path.join(stateDir, `workspace-${agentId}`, "photo.png")}`;
      const cfg = {} satisfies OpenClawConfig;

      await deliverMattermostReplyPayload({
        core,
        cfg,
        payload: { text: "caption", mediaUrl },
        to: "channel:town-square",
        accountId: "default",
        agentId,
        replyToId: "root-post",
        textLimit: 4000,
        tableMode: "off",
        sendMessage,
      });

      expect(sendMessage).toHaveBeenCalledTimes(1);
      const deliveryCall = sendMessage.mock.calls[0];
      expect(deliveryCall?.[0]).toBe("channel:town-square");
      expect(deliveryCall?.[1]).toBe("caption");
      expect(deliveryCall?.[2]).toEqual(
        expect.objectContaining({
          accountId: "default",
          mediaUrl,
          replyToId: "root-post",
        }),
      );
      expect(deliveryCall?.[2]?.mediaLocalRoots).toEqual(expect.any(Array));
      expect((deliveryCall?.[2]?.mediaLocalRoots as string[]).length).toBeGreaterThan(0);
    } finally {
      if (previousStateDir === undefined) {
        delete process.env.OPENCLAW_STATE_DIR;
      } else {
        process.env.OPENCLAW_STATE_DIR = previousStateDir;
      }
      await fs.rm(stateDir, { recursive: true, force: true });
    }
  });

  it("forwards replyToId for text-only chunked replies", async () => {
    const sendMessage = vi.fn(async () => undefined);
    const core = {
      channel: {
        text: {
          convertMarkdownTables: vi.fn((text: string) => text),
          resolveMarkdownTableMode: vi.fn(() => "off"),
          resolveTextChunkLimit: vi.fn(
            (_cfg: unknown, _channel: string, _accountId: string) => 4000,
          ),
          resolveChunkMode: vi.fn(() => "length"),
          chunkMarkdownTextWithMode: vi.fn(() => ["hello"]),
        },
      },
    } as any;

    await deliverMattermostReplyPayload({
      core,
      cfg: {} satisfies OpenClawConfig,
      payload: { text: "hello" },
      to: "channel:town-square",
      accountId: "default",
      agentId: "agent-1",
      replyToId: "root-post",
      textLimit: 4000,
      tableMode: "off",
      sendMessage,
    });

    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith("channel:town-square", "hello", {
      accountId: "default",
      replyToId: "root-post",
    });
  });

  it("honors collaboration speaker metadata for account and identity-specific delivery", async () => {
    const previousStateDir = process.env.OPENCLAW_STATE_DIR;
    const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), "openclaw-mm-state-"));
    process.env.OPENCLAW_STATE_DIR = stateDir;

    try {
      const sendMessage = vi.fn(async () => undefined);
      const core = {
        channel: {
          text: {
            convertMarkdownTables: vi.fn((text: string, mode: string) => `${mode}:${text}`),
            resolveMarkdownTableMode: vi.fn(() => "align"),
            resolveTextChunkLimit: vi.fn(() => 2048),
            resolveChunkMode: vi.fn(() => "length"),
            chunkMarkdownTextWithMode: vi.fn(() => ["align:hello"]),
          },
        },
      } as any;

      await deliverMattermostReplyPayload({
        core,
        cfg: {} satisfies OpenClawConfig,
        payload: {
          text: "hello",
          channelData: {
            collaborationDelivery: {
              visibleSpeaker: "architect",
              speakerAccountId: "ops",
            },
          },
        },
        to: "channel:town-square",
        accountId: "default",
        agentId: "product_manager",
        replyToId: "root-post",
        textLimit: 4000,
        tableMode: "off",
        sendMessage,
      });

      expect(core.channel.text.resolveMarkdownTableMode).toHaveBeenCalledWith({
        cfg: {},
        channel: "mattermost",
        accountId: "ops",
      });
      expect(core.channel.text.resolveTextChunkLimit).toHaveBeenCalledWith(
        {},
        "mattermost",
        "ops",
        { fallbackLimit: 4000 },
      );
      expect(sendMessage).toHaveBeenCalledWith("channel:town-square", "align:hello", {
        accountId: "ops",
        replyToId: "root-post",
      });
    } finally {
      if (previousStateDir === undefined) {
        delete process.env.OPENCLAW_STATE_DIR;
      } else {
        process.env.OPENCLAW_STATE_DIR = previousStateDir;
      }
      await fs.rm(stateDir, { recursive: true, force: true });
    }
  });
});
