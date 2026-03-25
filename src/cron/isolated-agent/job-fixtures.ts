type LooseRecord = Record<string, unknown>;

function mergeFixtureConfig(base: LooseRecord, override?: LooseRecord): LooseRecord {
  if (!override) {
    return base;
  }
  const baseEntrypoints = (base.entrypoints as LooseRecord | undefined) ?? {};
  const overrideEntrypoints = (override.entrypoints as LooseRecord | undefined) ?? {};
  const baseAgents = (base.agents as LooseRecord | undefined) ?? {};
  const overrideAgents = (override.agents as LooseRecord | undefined) ?? {};
  const baseAgentDefaults = (baseAgents.defaults as LooseRecord | undefined) ?? {};
  const overrideAgentDefaults = (overrideAgents.defaults as LooseRecord | undefined) ?? {};
  return {
    ...base,
    ...override,
    entrypoints: {
      ...baseEntrypoints,
      ...overrideEntrypoints,
    },
    agents: {
      ...baseAgents,
      ...overrideAgents,
      defaults: {
        ...baseAgentDefaults,
        ...overrideAgentDefaults,
      },
    },
  };
}

export function makeIsolatedAgentJobFixture(overrides?: LooseRecord) {
  return {
    id: "test-job",
    name: "Test Job",
    schedule: { kind: "cron", expr: "0 9 * * *", tz: "UTC" },
    sessionTarget: "isolated",
    payload: { kind: "agentTurn", message: "test" },
    ...overrides,
  } as never;
}

export function makeIsolatedAgentParamsFixture(overrides?: LooseRecord) {
  const restOverrides = Object.fromEntries(
    Object.entries(overrides ?? {}).filter(([key]) => key !== "cfg" && key !== "job"),
  );
  const cfgOverrides =
    overrides && "cfg" in overrides ? (overrides.cfg as LooseRecord | undefined) : undefined;
  const jobOverrides =
    overrides && "job" in overrides ? (overrides.job as LooseRecord | undefined) : undefined;
  return {
    cfg: mergeFixtureConfig(
      {
        entrypoints: {
          cron: { agentId: "default" },
          cli: { agentId: "default" },
        },
        agents: {
          members: [{ id: "default" }],
        },
      },
      cfgOverrides,
    ),
    deps: {} as never,
    job: makeIsolatedAgentJobFixture(jobOverrides),
    message: "test",
    sessionKey: "cron:test",
    ...restOverrides,
  };
}
