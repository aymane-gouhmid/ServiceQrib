import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const frontendPort = Number(process.env.SERVICEQRIB_E2E_FRONTEND_PORT || 3000);
const backendPort = Number(process.env.SERVICEQRIB_E2E_BACKEND_PORT || 5000);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: frontendPort,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${backendPort}` },
  },
  preview: {
    host: "127.0.0.1",
    port: frontendPort,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${backendPort}` },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
    include: ["src/test/**/*.{test,spec}.{js,jsx}"],
  },
});
