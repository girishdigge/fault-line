// Model configuration (requirements 4.1, 4.2; ADR-014). One model, no fallback, no routing.
export const ALLOWED_MODELS = ["gpt-6-luna"] as const;
export type AllowedModel = (typeof ALLOWED_MODELS)[number];
export const MODEL: AllowedModel = "gpt-6-luna";
export const REASONING_EFFORT = "low" as const;

export class ModelConfigError extends Error {
  readonly code = "MODEL_NOT_ALLOWED";
  constructor(requested: string) {
    super(`Model "${requested}" is not allowed. Only ${ALLOWED_MODELS.join(", ")} is supported.`);
    this.name = "ModelConfigError";
  }
}

/** Start-up check: returns the model if it is allow-listed, otherwise throws. */
export function assertAllowedModel(requested: string): AllowedModel {
  if (!(ALLOWED_MODELS as readonly string[]).includes(requested)) throw new ModelConfigError(requested);
  return requested as AllowedModel;
}
