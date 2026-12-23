import { defineConfig, devices } from "@playwright/test";

// Teste de ponta a ponta: sobe o sistema (já com `npm run build`) e usa um
// navegador de verdade. Use um banco SÓ para isso em DATABASE_URL: ele é usado
// do zero (o teste começa pela configuração inicial).
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: process.env.TESTAR_WEBKIT === "1"
    ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }]
    : [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
