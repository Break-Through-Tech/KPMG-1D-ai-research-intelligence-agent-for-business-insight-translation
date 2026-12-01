import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Both are set by docker-compose.override.yml when the dev server runs in a container.
const apiTarget = process.env.API_TARGET || "http://127.0.0.1:8000";
const usePolling = Boolean(process.env.VITE_USE_POLLING);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Inside Docker, file-change events from the host don't arrive, so check for changes on a timer.
    watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
    // /api/* → FastAPI backend (cd backend && uvicorn main:app --reload)
    proxy: {
      "/api": { target: apiTarget, rewrite: (path) => path.replace(/^\/api/, "") },
    },
  },
});
