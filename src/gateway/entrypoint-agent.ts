import { listAgentIds, resolveEntrypointAgentId } from "../agents/agent-scope.js";
import type { OpenClawConfig } from "../config/config.js";

export const GATEWAY_UI_ENTRYPOINT = "gateway_ui";

export function resolveGatewayUiAgentId(cfg: OpenClawConfig): string | undefined {
  return resolveEntrypointAgentId(cfg, GATEWAY_UI_ENTRYPOINT);
}

export function requireGatewayUiAgentId(cfg: OpenClawConfig): string {
  const agentId = resolveGatewayUiAgentId(cfg);
  if (!agentId) {
    throw new Error(
      "Missing entrypoints.gateway_ui.agentId. Configure the gateway/UI entrypoint explicitly.",
    );
  }
  if (!listAgentIds(cfg).includes(agentId)) {
    throw new Error(
      `entrypoints.gateway_ui.agentId "${agentId}" must reference a configured agent.`,
    );
  }
  return agentId;
}
