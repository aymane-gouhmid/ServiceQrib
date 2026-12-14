import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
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
      url: "http://127.0.0.1:5000/api/health",
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: "npm run preview",
      url: "http://localhost:3000",
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
