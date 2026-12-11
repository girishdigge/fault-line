import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./design/tokens.css";
import "./index.css";
import "./design/components.css";
import "./design/graph.css";
import { acceptMessage } from "./lib/sse";
import { getState } from "./lib/store";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

// Dev-only test hook (stripped from production builds): replays a raw SSE message through the same id check the stream uses.
if (import.meta.env.DEV) {
  (window as unknown as { __faultLine: unknown }).__faultLine = { deliver: acceptMessage, state: getState };
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
