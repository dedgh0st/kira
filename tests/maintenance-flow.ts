import { captureLayouts } from "./visual";
import { expect, type Page, type TestInfo, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Decrypter } from "age-encryption";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export async function maintenanceFlow(
  page: Page,
  visitor: APIRequestContext,
  password: string,
  info: TestInfo,
) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const confirm = (name: string) => modal.getByRole("button", { name, exact: true }).click();
  const post = (agent: APIRequestContext, action: string, data: object = {}) =>
    agent.post("/api?action=" + action, { headers: { "x-kira": "1" }, data });
  const label = (name: string) => page.getByLabel(name, { exact: true });
  await page.keyboard.press("Escape");
  await page.getByRole("navigation").getByRole("button", { name: "Settings" }).click();
  for (const action of [
    "monitoring",
    "maintenance",
    "retention",
    "cleanup",
    "revoke",
    "password",
    "backup",
  ])
    expect((await post(visitor, action)).status()).toBe(401);
  expect((await post(visitor, "login", { name: "", password })).ok()).toBeTruthy();
  await button("Security").click();
  await expect(
    page.getByText("Other session", { exact: false }).filter({ hasText: "Expires" }).first(),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("security.png") });
  await captureLayouts(page, info, "settings");
  await button("Sign out other sessions").click();
  await confirm("Sign out other sessions");
  await expect(page.getByText("No other active sessions.")).toBeVisible();
  expect((await post(visitor, "maintenance")).status()).toBe(401);
  await button("Storage & backup").click();
  await expect(page.getByText("Auto-cleanup off")).toBeVisible();
  await page.screenshot({ path: info.outputPath("storage.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 850 });
  await page.screenshot({ path: info.outputPath("storage-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("combobox", { name: "Delete unused images after" }).selectOption("30");
  await button("Review changes").click();
  await label("Current password").fill(password);
  await confirm("Update retention");
  await expect(page.getByText("Auto-cleanup · 30 days")).toBeVisible();
  const phrase = randomUUID();
  expect(
    (await post(page.request, "backup", { password: randomUUID(), passphrase: phrase })).status(),
  ).toBe(403);
  expect((await post(page.request, "backup", { password, passphrase: password })).status()).toBe(
    400,
  );
  await button("Create encrypted backup").click();
  await label("Current password").fill(password);
  await label("Backup passphrase").fill(phrase);
  await label("Confirm backup passphrase").fill(phrase);
  const downloaded = page.waitForEvent("download", { timeout: 40000 });
  await confirm("Create encrypted backup");
  await expect(modal).toHaveCount(0, { timeout: 30000 });
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.sqlite\.age$/);
  const bytes = await readFile(await file.path());
  expect(bytes.includes(Buffer.from("SQLite format"))).toBeFalsy();
  const key = new Decrypter();
  key.addPassphrase(phrase);
  const plain = await key.decrypt(bytes);
  const dir = mkdtempSync(path.join(tmpdir(), "kira-restore-"));
  try {
    const run = (action: string) =>
      spawnSync(process.execPath, ["scripts/storage.mjs", action], {
        input: plain,
        env: { ...process.env, KIRA_DATA: dir },
      });
    const verified = run("verify"),
      restored = run("restore");
    expect(verified.status).toBe(0);
    expect(restored.status).toBe(0);
    expect(restored.stdout.equals(verified.stdout)).toBeTruthy();
    const db = new DatabaseSync(path.join(dir, "kira.sqlite"), { readOnly: true });
    try {
      expect(db.prepare("SELECT count(*) AS n FROM sessions").get()?.n).toBe(0);
      expect(db.prepare("SELECT days FROM maintenance").get()?.days).toBe(30);
      const row = db.prepare("SELECT * FROM snapshots LIMIT 1").get();
      if (!row) throw Error("Missing restored version");
      for (const format of ["pdf", "docx", "zip"]) {
        const endpoint =
          "/api?action=download&id=" + row.report + "&version=" + row.version + "&format=" + format;
        expect(
          (await (await page.request.get(endpoint)).body()).equals(row[format] as Uint8Array),
        ).toBeTruthy();
      }
    } finally {
      db.close();
    }
    expect(run("restore").status).not.toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  await button("Security").click();
  await button("Change password").click();
  const next = randomUUID();
  await label("Current password").fill(password);
  await label("New password").fill(next);
  await label("Confirm new password").fill(randomUUID());
  await confirm("Change password");
  await expect(modal.getByRole("alert")).toContainText("does not match");
  await label("Confirm new password").fill(next);
  await confirm("Change password");
  await expect(button("Sign in")).toBeVisible();
  expect((await post(page.request, "login", { name: "", password })).status()).toBe(403);
  await label("Password").fill(next);
  await button("Sign in").click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}
