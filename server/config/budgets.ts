// ADR-015 budgets (requirements 4.6). Four separate counters plus time and token limits.
export const BUDGETS = {
  maxDispatchAttempts: 8,
  maxToolExecutions: 6,
  maxArgumentRepairs: 2,
  maxSubmitCalls: 1,
  maxManualRetries: 1,
  requestTimeoutMs: 60_000,
  investigationDeadlineMs: 120_000,
  maxOutputTokens: 2_000,
  defaultCeilingUsd: 0.12,
} as const;
export type Budgets = typeof BUDGETS;
