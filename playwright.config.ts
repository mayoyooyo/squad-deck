import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

const e2eDbPath = join(tmpdir(), `squad-deck-e2e-${process.pid}.db`);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    headless: true,
  },
  webServer: {
    command: "bun --bun next start -p 3100 -H 127.0.0.1",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      DATABASE_PATH: e2eDbPath,
      SQUAD_DECK_ADMIN_PIN: "123456",
      SQUAD_DECK_FRIEND_PIN: "654321",
      NODE_ENV: "production",
    },
  },
});
