# Architecture

```text
web (React + Vite) --REST + SSE, loopback--> server/http (Hono)
  server/investigations: single-flight lock, ids, state machine, cancel, SSE, trace
    server/guided   G1..G4 fixed sequences (no model)
    server/agent    bounded Luna loop (Responses API, gpt-6-luna only)
      server/tools      five read-only query templates + submit_finding schema
      server/relate     Database.open(readOnly), one connection, 5 s statement timeout
      server/evidence   registry, deterministic panels, citation validator, guardrails, graph
```

## Properties

- The store `data/faultline.rl` is opened read-only. No tool accepts raw Cypher; each takes validated arguments for a fixed template.
- The server binds `127.0.0.1` by default. The key lives in process memory only and is never logged.
- Deterministic panels (subject, parties, products, versions, counts, graph) are computed from tool results. The model contributes only a short narrative.
- The narrative is shown only after validation against the registry of tool results.

## The Luna loop

Limits (ADR-015): at most 8 dispatches (the last is forced to `submit_finding`), 6 tool executions, 2 argument repairs, 1 submit, one manual retry for a 5xx, 60 s per request, 120 s per investigation, 2,000 output tokens per request. SDK retries are disabled. There is no fallback model.

A response that is not `completed`, has an item that is not `completed`, or has unparseable arguments ends the investigation as `NARRATIVE_INCOMPLETE`. Nothing is sent back to the model and no repair is attempted.

## Cost ledger

Every dispatch reserves a worst-case amount (input bound priced as 30-minute cache writes, plus maximum output). Reported usage then replaces the reservation. A request with unusable usage keeps its reservation. Usage above the reservation or the input bound stops all further dispatch. The ceiling refuses dispatch inside the application. It is not a provider invoice cap.

## Live smoke test

`scripts/smoke-luna.mjs` reuses the production loop and validators with one ledger shared across R1, B07, C10 and C11. See the README for its guards.

## Optional read-only MCP access

An MCP-capable agent can query the same store without the workbench:

```sh
relate serve --mcp stdio --read-only --database data/faultline.rl
```

Copy `.kiro/settings/mcp.json.example` to `.kiro/settings/mcp.json` (git-ignored) to register it. The workbench does not depend on this.
