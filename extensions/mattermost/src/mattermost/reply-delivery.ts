import type { OpenClawConfig, PluginRuntime, ReplyPayload } from "openclaw/plugin-sdk/mattermost";
import { getAgentScopedMediaLocalRoots } from "openclaw/plugin-sdk/mattermost";
import { readCollaborationDeliveryChannelData } from "../../../../src/collaboration/delivery-channel-data.js";

type MarkdownTableMode = Parameters<PluginRuntime["channel"]["text"]["convertMarkdownTables"]>[1];

type SendMattermostMessage = (
  to: string,
  text: string,
  opts: {
    accountId?: string;
    mediaUrl?: string;
    mediaLocalRoots?: readonly string[];
    replyToId?: string;
  },
) => Promise<unknown>;

export async function deliverMattermostReplyPayload(params: {
  core: PluginRuntime;
  cfg: OpenClawConfig;
  payload: ReplyPayload;
  to: string;
  accountId: string;
  agentId?: string;
  replyToId?: string;
  textLimit: number;
  tableMode: MarkdownTableMode;
  sendMessage: SendMattermostMessage;
}): Promise<void> {
  const collaborationDelivery = readCollaborationDeliveryChannelData(params.payload);
  const effectiveAccountId = collaborationDelivery?.speakerAccountId ?? params.accountId;
  const effectiveAgentId = collaborationDelivery?.visibleSpeaker ?? params.agentId;
  const resolveMarkdownTableMode = params.core.channel.text.resolveMarkdownTableMode;
  const resolveTextChunkLimit = params.core.channel.text.resolveTextChunkLimit;
  const effectiveTableMode =
    typeof resolveMarkdownTableMode === "function" && effectiveAccountId !== params.accountId
      ? resolveMarkdownTableMode({
          cfg: params.cfg,
          channel: "mattermost",
          accountId: effectiveAccountId,
        })
      : params.tableMode;
  const effectiveTextLimit =
    typeof resolveTextChunkLimit === "function" && effectiveAccountId !== params.accountId
      ? resolveTextChunkLimit(params.cfg, "mattermost", effectiveAccountId, {
          fallbackLimit: params.textLimit,
        })
      : params.textLimit;
  const mediaUrls =
    params.payload.mediaUrls ?? (params.payload.mediaUrl ? [params.payload.mediaUrl] : []);
  const text = params.core.channel.text.convertMarkdownTables(
    params.payload.text ?? "",
    effectiveTableMode,
  );

  if (mediaUrls.length === 0) {
    const chunkMode = params.core.channel.text.resolveChunkMode(
      params.cfg,
      "mattermost",
      effectiveAccountId,
    );
    const chunks = params.core.channel.text.chunkMarkdownTextWithMode(
      text,
      effectiveTextLimit,
      chunkMode,
    );
    for (const chunk of chunks.length > 0 ? chunks : [text]) {
      if (!chunk) {
        continue;
      }
      await params.sendMessage(params.to, chunk, {
        accountId: effectiveAccountId,
        replyToId: params.replyToId,
      });
    }
    return;
  }

  const mediaLocalRoots = getAgentScopedMediaLocalRoots(params.cfg, effectiveAgentId);
  let first = true;
  for (const mediaUrl of mediaUrls) {
    const caption = first ? text : "";
    first = false;
    await params.sendMessage(params.to, caption, {
      accountId: effectiveAccountId,
      mediaUrl,
      mediaLocalRoots,
      replyToId: params.replyToId,
    });
  }
}
