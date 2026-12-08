// Semantics notes shown wherever the evidence could be over-read (requirements 9.4). Fixed wording; never model-authored.
export const SEMANTICS_NOTES = {
  registration: "current registration, not ownership",
  differentRegistrant: "a different current registrant is not proof of independent ownership or supply",
  alternativeSite: "an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability",
} as const;
export type SemanticsNoteKey = keyof typeof SEMANTICS_NOTES;
export const SEMANTICS_NOTE_LIST: readonly string[] = Object.values(SEMANTICS_NOTES);

/** Shortage records are dated public signals. They never state a cause. */
export const SHORTAGE_NOTE = "A shortage record is a dated public signal (posted date). It does not state a cause, and it does not link to a site.";
