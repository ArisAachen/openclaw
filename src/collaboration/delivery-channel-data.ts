import type { ReplyPayload } from "../auto-reply/types.js";

export type CollaborationDeliveryChannelData = {
  visibleSpeaker?: string;
  speakerAccountId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeToken(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function readCollaborationDeliveryChannelData(
  payloadOrChannelData: ReplyPayload | Record<string, unknown> | null | undefined,
): CollaborationDeliveryChannelData | undefined {
  const channelData =
    isRecord(payloadOrChannelData) && "text" in payloadOrChannelData
      ? isRecord((payloadOrChannelData as ReplyPayload).channelData)
        ? ((payloadOrChannelData as ReplyPayload).channelData as Record<string, unknown>)
        : undefined
      : isRecord(payloadOrChannelData)
        ? payloadOrChannelData
        : undefined;
  if (!channelData) {
    return undefined;
  }

  const raw =
    "collaborationDelivery" in channelData ? channelData.collaborationDelivery : undefined;
  if (!isRecord(raw)) {
    return undefined;
  }

  const visibleSpeaker = normalizeToken(raw.visibleSpeaker);
  const speakerAccountId = normalizeToken(raw.speakerAccountId);
  if (!visibleSpeaker && !speakerAccountId) {
    return undefined;
  }
  return {
    visibleSpeaker,
    speakerAccountId,
  };
}

export function applyCollaborationDeliveryChannelData(
  payload: ReplyPayload,
  data: CollaborationDeliveryChannelData | undefined,
): ReplyPayload {
  if (!data?.visibleSpeaker && !data?.speakerAccountId) {
    return payload;
  }
  return {
    ...payload,
    channelData: {
      ...payload.channelData,
      collaborationDelivery: {
        ...(data.visibleSpeaker ? { visibleSpeaker: data.visibleSpeaker } : {}),
        ...(data.speakerAccountId ? { speakerAccountId: data.speakerAccountId } : {}),
      },
    },
  };
}
