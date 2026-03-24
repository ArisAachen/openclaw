import type {
  BlockStreamingCoalesceConfig,
  DmPolicy,
  GroupPolicy,
  MarkdownConfig,
  ReplyToMode,
} from "./types.base.js";
import type { SecretInput } from "./types.secrets.js";

export type MattermostSurfaceChatMode = "oncall" | "onmessage" | "onchar";

export type MattermostSurfaceCommandsConfig = {
  native?: boolean | "auto";
  nativeSkills?: boolean | "auto";
  callbackPath?: string;
  callbackUrl?: string;
};

export type MattermostSurfaceInteractionsConfig = {
  callbackBaseUrl?: string;
  allowedSourceIps?: string[];
};

export type MattermostSurfaceActionsConfig = {
  reactions?: boolean;
};

export type MattermostSurfaceSharedConfig = {
  name?: string;
  capabilities?: string[];
  dangerouslyAllowNameMatching?: boolean;
  markdown?: MarkdownConfig;
  configWrites?: boolean;
  enabled?: boolean;
  baseUrl?: string;
  chatmode?: MattermostSurfaceChatMode;
  oncharPrefixes?: string[];
  requireMention?: boolean;
  dmPolicy?: DmPolicy;
  allowFrom?: Array<string | number>;
  groupAllowFrom?: Array<string | number>;
  groupPolicy?: GroupPolicy;
  textChunkLimit?: number;
  chunkMode?: "length" | "newline";
  blockStreaming?: boolean;
  blockStreamingCoalesce?: BlockStreamingCoalesceConfig;
  responsePrefix?: string;
  replyToMode?: ReplyToMode;
  actions?: MattermostSurfaceActionsConfig;
  commands?: MattermostSurfaceCommandsConfig;
  interactions?: MattermostSurfaceInteractionsConfig;
};

export type MattermostSurfaceDefaultsConfig = MattermostSurfaceSharedConfig;

export type MattermostSurfaceAccountConfig = MattermostSurfaceSharedConfig & {
  botToken?: SecretInput;
};

export type MattermostSurfaceConfig = {
  defaults?: MattermostSurfaceDefaultsConfig;
  accounts?: Record<string, MattermostSurfaceAccountConfig>;
};

export type AgentMattermostSurfaceConfig = {
  enabled?: boolean;
  accountId?: string;
};

export type AgentSurfacesConfig = {
  mattermost?: AgentMattermostSurfaceConfig;
};

export type SurfacesConfig = {
  mattermost?: MattermostSurfaceConfig;
};
