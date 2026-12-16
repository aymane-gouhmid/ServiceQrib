import { defineConfig } from "@playwright/test";

const frontendPort = Number(process.env.SERVICEQRIB_E2E_FRONTEND_PORT || 3000);
const backendPort = Number(process.env.SERVICEQRIB_E2E_BACKEND_PORT || 5000);

export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${frontendPort}`,
    headless: true,
    launchOptions: process.env.SERVICEQRIB_CHROMIUM_PATH
      ? { executablePath: process.env.SERVICEQRIB_CHROMIUM_PATH }
      : {},
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: [
    {
      command: "node e2e/start-backend.cjs",
      url: `http://127.0.0.1:${backendPort}/api/health`,
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: "npm run preview",
      url: `http://127.0.0.1:${frontendPort}`,
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
