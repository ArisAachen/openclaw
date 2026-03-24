import { splitMediaFromOutput } from "../../media/parse.js";
import { parseInlineDirectives } from "../../utils/directive-tags.js";
import { isSilentReplyText, SILENT_REPLY_TOKEN } from "../tokens.js";

export type ReplyDirectiveParseResult = {
  text: string;
  mediaUrls?: string[];
  mediaUrl?: string;
  replyToId?: string;
  replyToCurrent: boolean;
  replyToTag: boolean;
  audioAsVoice?: boolean;
  actionPlan?: unknown;
  isSilent: boolean;
};

const ACTION_PLAN_RE = /\[\[\s*action_plan\s*:\s*([\s\S]*?)\s*\]\]/gi;

function normalizeDirectiveWhitespace(text: string): string {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .trim();
}

export function parseReplyDirectives(
  raw: string,
  options: { currentMessageId?: string; silentToken?: string; parseActionPlan?: boolean } = {},
): ReplyDirectiveParseResult {
  const split = splitMediaFromOutput(raw);
  let text = split.text ?? "";

  const replyParsed = parseInlineDirectives(text, {
    currentMessageId: options.currentMessageId,
    stripAudioTag: false,
    stripReplyTags: true,
  });

  if (replyParsed.hasReplyTag) {
    text = replyParsed.text;
  }

  let actionPlan: unknown;
  if (options.parseActionPlan !== false && text.includes("[[")) {
    text = text.replace(ACTION_PLAN_RE, (match, jsonRaw: string) => {
      try {
        actionPlan = JSON.parse(jsonRaw);
        return " ";
      } catch {
        return match;
      }
    });
    text = normalizeDirectiveWhitespace(text);
  }

  const silentToken = options.silentToken ?? SILENT_REPLY_TOKEN;
  const isSilent = isSilentReplyText(text, silentToken);
  if (isSilent) {
    text = "";
  }

  return {
    text,
    mediaUrls: split.mediaUrls,
    mediaUrl: split.mediaUrl,
    replyToId: replyParsed.replyToId,
    replyToCurrent: replyParsed.replyToCurrent,
    replyToTag: replyParsed.hasReplyTag,
    audioAsVoice: split.audioAsVoice,
    actionPlan,
    isSilent,
  };
}
