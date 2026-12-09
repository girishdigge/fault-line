// Server entry (design §1, §11). Loopback by default; the key stays in this process.
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createClientFromEnv } from "./agent/client.js";
import { EnvError, parseEnv, usdToNano } from "./config/env.js";
import { createApp } from "./http/routes.js";
import { installShutdownHandlers, InvestigationManager } from "./investigations/manager.js";
import { createLogger } from "./log.js";
import { openStore, StoreError, storeInfo } from "./relate/store.js";
import { TEMPLATES } from "./tools/templates.js";
import { EXPLORE_TEMPLATES } from "./explore/templates.js";
import { GRAPH_TEMPLATES } from "./evidence/graph.js";
async function main(): Promise<void> {
  let config;
  try {
    config = parseEnv();
  } catch (e) {
    if (e instanceof EnvError) {
      createLogger().log("error", "startup_failed", { code: e.code, message: e.message });
      process.exit(1);
    }
    throw e;
  }
  const logger = createLogger({ secrets: [config.apiKey] });
  try {
    // The evidence-path template is server-only: runTool never dispatches it, so the model cannot reach it.
    await openStore({ templates: { ...TEMPLATES, ...GRAPH_TEMPLATES, ...EXPLORE_TEMPLATES }, ...(config.storePath ? { storePath: config.storePath } : {}) });
  } catch (e) {
    if (e instanceof StoreError) {
      logger.log("error", "startup_failed", { code: e.code, message: e.message });
      process.exit(1);
    }
    throw e;
  }
  const client = createClientFromEnv({ OPENAI_API_KEY: config.apiKey ?? undefined });
  const manager = new InvestigationManager({ client, loop: { ceilingNano: usdToNano(config.maxUsdPerInvestigation) } });
  const staticDir = fileURLToPath(new URL("../web/dist", import.meta.url));
  const app = createApp({ manager, store: storeInfo, aiConfigured: client !== null, logger, staticDir });
  const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
    logger.log("info", "listening", { host: info.address, port: info.port, ai: client ? "available" : "not-configured" });
  });
  installShutdownHandlers(manager, undefined, () => {
    server.close();
  });
}
void main();
