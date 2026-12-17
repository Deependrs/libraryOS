import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45000,
  retries: process.env.CI ? 1 : 0,
  webServer: process.env.APP_URL
    ? undefined
    : {
        command: "npm run start -- -p 3000",
        url: "http://127.0.0.1:3000",
        reuseExistingServer: true,
        timeout: 60000,
      },
  use: {
    baseURL: process.env.APP_URL || "http://127.0.0.1:3000",
    headless: true,
    ...(process.env.CI ? {} : { channel: "msedge" }),
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /mobile-android\.spec\.ts/,
      use: {
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "android-mobile",
      use: {
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
});
