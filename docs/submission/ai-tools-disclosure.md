# AI-assisted development and tool disclosure (DRAFT for owner review)

Status: draft. Nothing here has been submitted. Statements marked **owner-stated** come from the owner's instruction in S7-06B and are recorded as given. Items marked **[confirm]** are not established by any evidence I can see and must be filled in by the owner before Devpost submission. I have not invented any of them.

## 1. AI tools used to develop Fault Line

| Tool | Role | Basis |
|---|---|---|
| **ChatGPT (OpenAI GPT-6)** | Product and technical planning; architecture discussions; review of implementation transcripts and technical decisions; drafting the prompts given to Kiro; preparing the demo script and submission documentation. ChatGPT did not run commands in the owner's WSL environment and did not modify the repository directly. Its outputs reached the project only through the owner, who pasted or applied them. | Owner-stated (S7-06B) |
| **Kiro** (IDE and workflow agents) | Executed work in the repository: research, code and test authoring, reviews, audits and the Stage 7 documents. | Stage 5C records name Kiro IDE and `wf-coder` workflow agents. The Stage 7 sessions (S7-00 to S7-06B) ran in Kiro. |
| Model(s) behind Kiro | Not recorded in the repository for the development sessions. The Stage 5C experiment reports `claude-opus-5.5` (effort high), "as reported by the workflow launcher", for that experiment only. The Stage 7 orchestrator session reports its model as "Auto" (selected dynamically by the server), so the underlying model is not known from the session. | **[confirm]** which model(s) Kiro used for each development session. Do not assume Stage 5C's model applies to all sessions. |
| Any other AI assistant | None recorded beyond ChatGPT and Kiro. | **[confirm]** that no other assistant (for example Copilot or other chat tools) was used, or add it. |

Draft statement for the Devpost AI disclosure, to adapt after confirming:

> Fault Line was developed with substantial AI assistance. The owner used ChatGPT (OpenAI GPT-6) for planning, architecture discussion, review of implementation transcripts, drafting prompts, and preparing the demo script and submission documents. ChatGPT did not execute commands or edit the repository. Kiro AI agents carried out the implementation work in the repository: research, code, tests, reviews and audits. **[confirm: Kiro model(s) used]**. Approximately **[confirm: share of application code and tests written by AI]** of the application code and tests were written by AI agents. The owner set the product scope, chose the data and evidence rules and made the decisions recorded in the project's ADRs. No language model produces any number, path or citation shown in the Guided investigations.

## 2. Stage 5C agent evaluation (historical, not an application feature)

- What it was: a research experiment. A Kiro agent was given natural-language questions and a read-only Relate MCP connection (`relate serve --mcp stdio --read-only`) to the canonical Stage 5B research store.
- Result recorded in the research package: 12 blind questions, 10 correct, 2 appropriate abstentions, 0 incorrect. All seven runs used the same model and harness (`claude-opus-5.5`). Repeatability across models was not tested.
- It used Kiro's own model access. No application code, no UI and no API key were involved.
- It ran against the Stage 5B research store, not against the packaged application store `data/faultline.rl`.
- The research package lives outside this repository (`research/` next to `fault-line/`). It is not part of the public repo.

How it may be described: "In a separate earlier experiment, a Kiro agent answered blind questions over a read-only Relate MCP connection." It must not be described as a feature of the shipped application, as live-validated product behavior, as a benchmark of the application, or as the model used for development.

## 3. Current application functionality

- Guided mode (G1 to G4) is deterministic. It runs fixed query sequences against the embedded Relate store and calls no model. It needs no API key. It is the primary demonstrated experience. Verified in S7-00: all four guided investigations completed with the key unset and with outbound network blocked.
- No language model generates any number, path or citation in Guided mode.
- Relate 1.5.0 runs embedded in the Node process, opening `data/faultline.rl` read-only.
- The `.kiro/settings/mcp.json.example` file shows how an MCP-capable agent could attach read-only to the same store. It is optional and separate from the application.

## 4. Optional AI analyst mode (not live-validated)

- The repository contains an "AI analyst" mode that uses `gpt-6-luna` through the OpenAI Responses API. It requires a user-supplied `OPENAI_API_KEY`, which the server reads only from its process environment. `npm start` does not load `.env`; see the README and `.env.example` for the exact start command.
- **"AI available" in the header means only that a key was detected in the environment.** It does not prove that the key is valid, that the account has access to the model, or that the provider accepted a request. No provider request has been made for this submission, so authentication and end-to-end operation are unverified.
- The mode is tested offline using recorded fixtures and an injected `fetch`. Those fixtures are recordings of earlier evaluation outputs and are not live model testing. The live smoke script (`scripts/smoke-luna.mjs`) requires separate authorization and has not been run.
- Repository docs record that `gpt-6-luna` did not qualify under the project's own evaluation (ADR-005, 0/4 in Phase A of Plan B) and was selected by a human override (ADR-014). That is a product decision, not a benchmark result. This decision and the model were not changed.
- Decision for Stage 7: live AI integration is deferred. It is not a dependency of the submission, and the demonstration does not use it.
- Disclosure wording: "An optional AI analyst mode exists in the code and is covered by offline tests with recorded fixtures. It has not been validated against the live provider and is not used in the demo."

## 5. Third-party data, libraries and assets

| Item | Note |
|---|---|
| Data | Declared manufacturing relationships and public signals from public regulatory sources. Sources, dates and methodology: `docs/provenance.md`. |
| Libraries | Listed in `package.json` and `package-lock.json`. Declared licences of direct dependencies, read from `node_modules` in S7-06A: MIT for 26 packages (including Hono, React, Vite, `@xyflow/react`, TanStack Query, Zod, Tailwind); Apache-2.0 for `@playwright/test`, `typescript`, `@relate/relate`, `openai`, `class-variance-authority`; ISC for `lucide-react` (the UI icons). |
| Images, fonts, audio, video | None tracked in the repository. The UI uses system fonts. |
| Relate | `@relate/relate` 1.5.0, used embedded. |
| Owner's final licence and asset review | **[confirm]** The facts above are an inventory, not the owner's sign-off. Transitive dependencies were not reviewed. |

## 6. Owner confirmations still needed for this document

| # | Item | Status |
|---|---|---|
| 1 | Kiro development-session model(s) | **[confirm]** pending |
| 2 | Approximate AI contribution to application code and tests | **[confirm]** pending |
| 3 | Owner's final licence and asset review | **[confirm]** pending |
| 4 | That no AI assistant other than ChatGPT and Kiro was used | **[confirm]** pending |
| 5 | That the ChatGPT description in section 1 is accurate and complete | Owner-stated; please re-read before submission |

## 7. Claims to avoid

- Do not call Stage 5C results an application feature, a live demo, a benchmark of the application, or validation of AI mode.
- Do not call `gpt-6-luna` "qualified". Repository docs say it did not qualify.
- Do not say a model produced the Guided results.
- Do not say `AI available` means the optional mode works.
- Do not say ChatGPT wrote, ran or committed code in the repository.
- Do not assume one model wrote the whole application.
- Do not imply Fault Line establishes actual supply resilience, ownership, capacity or availability.
