import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const identityProxyTarget = process.env.IDENTITY_PROXY_TARGET || "http://identity-service:8000";
const eventsProxyTarget = process.env.EVENTS_PROXY_TARGET || "http://events-service:8000";
const comprasProxyTarget = process.env.COMPRAS_PROXY_TARGET || "http://compras-service:8000";
const assistantProxyTarget = process.env.ASSISTANT_PROXY_TARGET || comprasProxyTarget;

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5174,
    strictPort: true,
    cors: false,
    proxy: {
      "/auth": { target: identityProxyTarget },
      "/admin": { target: identityProxyTarget },
      "/eventos": { target: eventsProxyTarget },
      "/compras": { target: comprasProxyTarget },
      "/asistente": { target: assistantProxyTarget },
    },
  },
});
