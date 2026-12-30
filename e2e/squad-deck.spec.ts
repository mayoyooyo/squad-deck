import { expect, test, type Locator } from "@playwright/test";

const PRIVATE_IP_RE =
  /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/;

async function expectNoTransformedModalAncestors(dialog: Locator) {
  await expect
    .poll(async () =>
      dialog.evaluate((el) => {
        const backdrop = el.parentElement;
        if (!backdrop) return ["missing-backdrop"];
        if (backdrop.parentElement !== document.body) {
          return [`not-portaled-to-body:${backdrop.parentElement?.tagName ?? "none"}`];
        }
        const bcs = getComputedStyle(backdrop);
        const offenders: string[] = [];
        if (bcs.position !== "fixed") offenders.push(`backdrop-pos:${bcs.position}`);
        if (bcs.transform !== "none") offenders.push(`backdrop-transform:${bcs.transform}`);
        if (bcs.perspective !== "none") offenders.push(`backdrop-perspective:${bcs.perspective}`);
        if (bcs.filter !== "none") offenders.push(`backdrop-filter:${bcs.filter}`);
        return offenders;
      })
    )
    .toEqual([]);

  const metrics = await dialog.evaluate((el) => {
    const backdrop = el.parentElement!;
    const r = backdrop.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      vw: window.innerWidth,
      vh: window.innerHeight,
      position: getComputedStyle(backdrop).position,
    };
  });
  expect(metrics.position).toBe("fixed");
  expect(Math.abs(metrics.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(metrics.y)).toBeLessThanOrEqual(1);
  expect(metrics.width).toBeGreaterThanOrEqual(metrics.vw - 1);
  expect(metrics.height).toBeGreaterThanOrEqual(metrics.vh - 1);
}

test.describe("Squad Deck v2.6.0 End-to-End", () => {
  test("signed-out home gate, theme toggle, no /settings nav link, and /picker redirect", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign In with Steam" })).toBeVisible();
    await expect(page.locator('a[href="/login"]').first()).toBeVisible();

    // English-only UI and removed /settings nav link
    await expect(page.getByRole("button", { name: /Toggle Thai/i })).toHaveCount(0);
    await expect(page.locator('header a[href="/settings"]')).toHaveCount(0);
    await expect(page.locator('header a[href="/picker"]')).toHaveCount(0);

    // Dark/Light toggle
    const themeBtn = page.getByRole("button", { name: "Toggle dark and light mode" });
    await expect(themeBtn).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await themeBtn.click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await themeBtn.click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    // /picker redirects to /
    await page.goto("/picker");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Sign In with Steam" })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("login page exposes Steam OpenID sign-in and Guest Quick View controls", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: /Claim Host & Get Started|Sign in to Squad Deck/ })
    ).toBeVisible();

    const steamLink = page.getByRole("link", { name: "Sign in with Steam" });
    await expect(steamLink).toBeVisible();
    await expect(steamLink).toHaveAttribute("href", "/api/auth/steam/login");

    const guestInput = page.getByLabel("Guest Quick View (Read-Only)");
    await expect(guestInput).toBeVisible();
    await expect(guestInput).toHaveAttribute("placeholder", "SteamID64 or Steam profile URL");
    await expect(page.getByRole("button", { name: "View Library" })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("server deck PIN gate, modal containment, create/clone/logs/backups/delete, and no lanIp leak on /status", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // PIN gate blocks /servers initially
    await page.goto("/servers");
    await expect(page.getByRole("heading", { name: "Server Deck PIN Required" })).toBeVisible();

    // Wrong PIN fails inline
    await page.getByPlaceholder("Enter Server PIN...").fill("000000");
    await page.getByRole("button", { name: "Unlock Server Deck" }).click();
    await expect(page.getByText("Incorrect Admin PIN.")).toBeVisible();

    // Correct PIN unlocks Server Deck v2.6.0
    await page.getByPlaceholder("Enter Server PIN...").fill("123456");
    await page.getByRole("button", { name: "Unlock Server Deck" }).click();
    await expect(page.getByRole("heading", { name: "Home Server Deck" })).toBeVisible();
    await expect(page.getByText(/Control Plane · v2\.6\.0/)).toBeVisible({ timeout: 5_000 });

    // Open Create Server wizard and verify fixed modal has no transformed ancestors
    await page.getByRole("button", { name: "Create Server" }).first().click();
    const createDialog = page.getByRole("dialog");
    await expect(createDialog).toBeVisible();
    await expectNoTransformedModalAncestors(createDialog);

    // Step 1 -> Step 2 -> Step 3 -> Deploy Core Keeper Squad (port 27015)
    await createDialog.getByRole("button", { name: "Next Step" }).click();
    await createDialog.getByRole("button", { name: "Next Step" }).click();
    await createDialog.getByRole("button", { name: "Deploy Server" }).click();
    await expect(page.getByText(/Created "Core Keeper Squad" on port 27015/)).toBeVisible({
      timeout: 15_000,
    });
    await createDialog.getByRole("button", { name: "Done & View Dashboard" }).click();
    await expect(createDialog).toBeHidden();

    // Clone server -> port 27016
    await page.locator('button[title="Clone server"]').first().click();
    await expect(page.getByText(/Cloned "Core Keeper Squad" onto port 27016/)).toBeVisible({
      timeout: 15_000,
    });

    // Console & Logs modal opens cleanly, filters, and closes via Escape
    await page.getByRole("button", { name: "Logs" }).first().click();
    const consoleDialog = page.getByRole("dialog");
    await expect(consoleDialog).toBeVisible();
    await expect(consoleDialog.getByRole("heading", { name: /Console & Logs —/ })).toBeVisible();
    await expectNoTransformedModalAncestors(consoleDialog);
    await consoleDialog.getByPlaceholder(/Filter logs/).fill("local-preview");
    await page.keyboard.press("Escape");
    await expect(consoleDialog).toBeHidden();

    // Backups modal creates a snapshot and closes via Escape
    await page.getByRole("button", { name: "Backups" }).first().click();
    const backupDialog = page.getByRole("dialog");
    await expect(backupDialog).toBeVisible();
    await expect(backupDialog.getByRole("heading", { name: /Backups —/ })).toBeVisible();
    await backupDialog.getByRole("button", { name: "Create Backup" }).click();
    await expect(backupDialog.getByText(/Simulated backup snapshot/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(backupDialog).toBeHidden();

    // Audit log filter + CSV link visible
    await expect(page.getByText("Recent Activity & Audit Log")).toBeVisible();
    await expect(page.getByRole("link", { name: "CSV" })).toBeVisible();

    // /status exposes zero lanIp field and zero private LAN IP addresses
    const statusApiRes = await page.request.get("/api/status");
    expect(statusApiRes.ok()).toBe(true);
    const statusApiText = await statusApiRes.text();
    expect(statusApiText).not.toContain("lanIp");
    expect(statusApiText).not.toMatch(PRIVATE_IP_RE);

    await page.goto("/status");
    await expect(page.getByRole("heading", { name: "Game Server Status" })).toBeVisible();
    await expect(page.getByText("Core Keeper Squad").first()).toBeVisible();
    const statusBodyText = await page.locator("body").innerText();
    expect(statusBodyText).not.toContain("lanIp");
    expect(statusBodyText).not.toMatch(PRIVATE_IP_RE);

    // Delete server via in-page confirm modal (no window.confirm)
    await page.goto("/servers");
    await expect(page.getByRole("heading", { name: "Home Server Deck" })).toBeVisible();
    await page.locator('button[title="Delete server"]').first().click();
    const deleteDialog = page.getByRole("dialog");
    await expect(deleteDialog).toBeVisible();
    await expectNoTransformedModalAncestors(deleteDialog);
    await deleteDialog.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(page.getByText("Executed delete.")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("status, discover, free games, and custom 404 load cleanly with zero pageerror", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    const statusRes = await page.request.get("/api/status");
    expect(statusRes.ok()).toBe(true);
    const statusJsonText = await statusRes.text();
    expect(statusJsonText).not.toContain("lanIp");
    expect(statusJsonText).not.toMatch(PRIVATE_IP_RE);

    await page.goto("/status");
    await expect(page.getByRole("heading", { name: "Game Server Status" })).toBeVisible();
    expect(await page.locator("body").innerText()).not.toMatch(PRIVATE_IP_RE);

    await page.goto("/discover");
    await expect(
      page.getByRole("heading", { name: /Games your squad doesn't own yet/ })
    ).toBeVisible();
    await page.getByRole("button", { name: /Advisor \(\d+\)/ }).click();
    await expect(page.getByText("Single-Copy Co-op Advisor", { exact: true })).toBeVisible();

    await page.goto("/free");
    await expect(page.getByRole("heading", { name: "Free Games Radar" })).toBeVisible();

    const resp = await page.goto("/does-not-exist-e2e");
    expect(resp?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
