// Preload for `npm start`: lets plain Node run the TypeScript server sources (no build step, no extra dependency).
// Usage: node --import ./scripts/register-ts.mjs server/index.ts
import { register } from "node:module";
register("./ts-loader.mjs", import.meta.url);
