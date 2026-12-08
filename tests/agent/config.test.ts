// T4.1: model allow-list and budgets. Requirements 4.1, 4.2, 4.6. NF-02: model override refused.
import { describe, expect, it } from "vitest";
import { ALLOWED_MODELS, MODEL, ModelConfigError, REASONING_EFFORT, assertAllowedModel } from "../../server/config/models.js";
import { BUDGETS } from "../../server/config/budgets.js";

describe("model configuration", () => {
  it("allows only gpt-6-luna at low effort", () => {
    expect(ALLOWED_MODELS).toEqual(["gpt-6-luna"]);
    expect(MODEL).toBe("gpt-6-luna");
    expect(REASONING_EFFORT).toBe("low");
    expect(assertAllowedModel("gpt-6-luna")).toBe("gpt-6-luna");
  });
  it.each(["gpt-5", "gpt-6-luna-mini", "GPT-6-LUNA", "", "gpt-6-luna "])("NF-02 refuses override %j", (m) => {
    expect(() => assertAllowedModel(m)).toThrow(ModelConfigError);
  });
});

describe("ADR-015 budgets", () => {
  it("has the frozen values", () => {
    expect(BUDGETS).toMatchObject({
      maxDispatchAttempts: 8,
      maxToolExecutions: 6,
      maxArgumentRepairs: 2,
      maxSubmitCalls: 1,
      requestTimeoutMs: 60_000,
      investigationDeadlineMs: 120_000,
      maxOutputTokens: 2_000,
      defaultCeilingUsd: 0.12,
    });
  });
});
