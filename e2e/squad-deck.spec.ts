import { expect, test } from "@playwright/test";

test.describe("Squad Deck v0.9.0 End-to-End", () => {
  test("seeds demo library, filters, saves game notes, toggles TH/EN & theme", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    await expect(page.getByText("Your Squad Deck library is ready to sync")).toBeVisible();

    // Load Demo Steam Family Library
    await page.getByRole("button", { name: "Load Demo Steam Family Library" }).click();
    await expect(page.getByText(/Showing \d+ of 13 games/)).toBeVisible({ timeout: 15_000 });

    // TH/EN toggle in Navbar
    const langBtn = page.getByRole("button", { name: "Toggle Thai and English language" });
    await langBtn.click();
    await expect(langBtn).toHaveText("TH");
    await expect(page.getByRole("link", { name: "คลังเกม" })).toBeVisible();
    await langBtn.click();
    await expect(langBtn).toHaveText("EN");

    // Dark/Light toggle
    await page.getByRole("button", { name: "Toggle Dark and Light Mode" }).click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await page.getByRole("button", { name: "Toggle Dark and Light Mode" }).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    // Remote Play filter toggle
    await page.getByRole("button", { name: "1-Click Remote Play Ready" }).click();
    await expect(page.getByRole("button", { name: "Showing Remote Play Ready" })).toBeVisible();

    // Open first game detail page & persist notes
    await page.locator("article a").first().click();
    await expect(page).toHaveURL(/\/games\/\d+/);
    const notes = page.locator("textarea");
    await expect(notes).toBeVisible();
    await notes.fill("Playwright E2E persistent note!");
    await page.getByRole("button", { name: /Save Notes/ }).click();
    await expect(page.getByText("Saved to SQLite")).toBeVisible();
    await page.reload();
    await expect(page.locator("textarea")).toHaveValue("Playwright E2E persistent note!");

    expect(errors).toEqual([]);
  });

  test("picker shortlist -> vote room inline validation -> cast vote -> leader", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/picker");
    await expect(page.getByRole("heading", { name: "Tonight's Picker" })).toBeVisible();
    await expect(page.getByText(/Roulette Shortlist \(\d+ games\)/)).toBeVisible();

    // Verify removed GameNightScheduler is NOT present
    await expect(page.getByText("Schedule Game Night")).toHaveCount(0);

    // Open Squad Vote Room
    await page.getByRole("button", { name: "Open Squad Vote Room" }).click();
    await expect(page).toHaveURL(/\/vote\/[A-Z0-9]+/);

    // Voting without nickname shows inline error (no native alert)
    await page.getByLabel("Your Nickname").fill("");
    await page.getByRole("button", { name: /Up \(0\)/ }).first().click();
    await expect(page.getByText("Enter your nickname first so the squad knows who voted!")).toBeVisible();

    // Enter nickname & cast vote
    await page.getByLabel("Your Nickname").fill("E2ETester");
    await page.getByRole("button", { name: /Up \(0\)/ }).first().click();
    await expect(page.getByText(/Current Leader · Score 2/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("admin PIN gate -> create server -> clone -> console -> backup -> settings -> friend wake -> delete", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // Admin gate blocks /servers initially
    await page.goto("/servers");
    await expect(page.getByRole("heading", { name: "Admin PIN Required" })).toBeVisible();

    // Wrong PIN fails inline
    await page.getByPlaceholder("Enter PIN...").fill("000000");
    await page.getByRole("button", { name: "Unlock Server Deck" }).click();
    await expect(page.getByText("Incorrect Admin PIN.")).toBeVisible();

    // Correct PIN unlocks Server Deck v0.9.0
    await page.getByPlaceholder("Enter PIN...").fill("123456");
    await page.getByRole("button", { name: "Unlock Server Deck" }).click();
    await expect(page.getByText("Dedicated Server Control Plane · v0.9.0")).toBeVisible();

    // Create Minecraft server via modal
    await page.getByRole("button", { name: "Create Server" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Create Server" }).last().click();
    await expect(page.getByText(/Created "Minecraft Squad" on port 25565/)).toBeVisible();

    // Clone server -> port 25566
    await page.locator('button[title="Clone server"]').first().click();
    await expect(page.getByText(/Cloned "Minecraft Squad" onto port 25566/)).toBeVisible();

    // Console & Logs modal opens cleanly
    await page.locator('button[title="Console & Logs"]').first().click();
    await expect(page.getByText(/Console & Logs/)).toBeVisible();
    await page.getByPlaceholder(/Filter logs/).fill("local-preview");
    await page.keyboard.press("Escape");

    // Backups modal creates snapshot
    await page.locator('button[title="Backups"]').first().click();
    await expect(page.getByRole("heading", { name: /Backups —/ })).toBeVisible();
    await page.getByRole("button", { name: "Create Backup" }).click();
    await expect(page.getByRole("dialog").getByText(/Simulated backup snapshot/)).toBeVisible();
    await page.keyboard.press("Escape");

    // Audit log filter + CSV link visible
    await expect(page.getByText("Recent Activity & Audit Log")).toBeVisible();
    await expect(page.getByRole("link", { name: "CSV" })).toBeVisible();

    // Settings page shows unlocked Home Server Defaults & saves
    await page.goto("/settings");
    await expect(page.getByText("Home Server Defaults (SQLite)")).toBeVisible();
    const tailscaleInput = page.locator("input").nth(1);
    await expect(tailscaleInput).toBeVisible();

    // Friend Status page works cleanly & wakes server
    await page.goto("/status");
    await expect(page.getByRole("heading", { name: "Game Servers Live Status" })).toBeVisible();
    await expect(page.getByText("Minecraft Squad").first()).toBeVisible();
    await page.getByRole("button", { name: "Wake Server" }).first().click();
    await expect(page.getByText(/Woke "Minecraft Squad/)).toBeVisible();

    // Navigate back & delete via in-page confirm modal (no window.confirm)
    await page.goto("/servers");
    await page.locator('button[title="Delete"]').first().click();
    await expect(page.getByRole("button", { name: "Confirm Delete" })).toBeVisible();
    await page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(page.getByText(/Removed server/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("discover, free games, and custom 404 page load cleanly", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: /Games your squad/ })).toBeVisible();
    await page.getByRole("button", { name: /1-Copy Advisor/ }).click();
    await expect(page.getByText("Single-Copy Co-op Advisor", { exact: true })).toBeVisible();

    await page.goto("/free");
    await expect(page.getByRole("heading", { name: /Free Games/i })).toBeVisible();

    const resp = await page.goto("/does-not-exist-e2e");
    expect(resp?.status()).toBe(404);
    await expect(page.getByText("Page not found")).toBeVisible();

    expect(errors).toEqual([]);
  });
});
