import { defineConfig } from "@playwright/test";

const preview = process.env.PDF_TEST_PREVIEW === "1";
const port = preview ? 18544 : 18543;
const base = preview ? "/scoremap-test/" : "/";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: {
    browserName: "chromium",
    baseURL: `http://127.0.0.1:${port}${base}`,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: preview
      ? `npm run build -- --base ${base} && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort --base ${base}`
      : `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}${base}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
