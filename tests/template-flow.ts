import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { State } from "@/lib/model";

export async function templateFlow(page: Page, info: TestInfo) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const action = (name: string) => modal.getByRole("button", { name, exact: true });
  const card = (name: string) => page.getByRole("article", { name, exact: true });
  const field = (name: string) => modal.getByLabel(name, { exact: true });
  const snapshot = async () => (await (await page.request.get("/api")).json()) as State;
  const open = () =>
    page.getByRole("navigation").getByRole("button", { name: "Report templates" }).click();
  const shot = async (name: string) =>
    page.screenshot({ path: info.outputPath(name + ".png"), fullPage: true });
  await button("All reports").click();
  await open();
  await expect(page.getByRole("article")).toHaveCount(3);
  await button("New template").click();
  await modal.getByRole("button", { name: /Pentest Client assessment/ }).click();
  await field("Template name").fill("Web application");
  await field("Description").fill("External assessment with a custom methodology.");
  await action("Midnight").click();
  await field("Methodology starter text").fill("Review the agreed test scope.");
  await action("Preview").click();
  await expect(modal).toContainText("Review the agreed test scope.");
  await action("Save template").click();
  const web = card("Web application");
  await web.getByTitle("Set default").click();
  await expect(web.getByTitle("Current default")).toBeVisible();
  await card("Bug bounty").getByTitle("Duplicate").click();
  await field("Template name").fill("Disclosure");
  await modal.getByRole("combobox", { name: "Submission format" }).selectOption("HackerOne");
  await action("Save template").click();
  await card("Disclosure").getByTitle("Set default").click();
  await expect(card("Disclosure").getByTitle("Current default")).toBeVisible();
  await page.reload();
  await open();
  await expect(web.getByTitle("Current default")).toBeVisible();
  await shot("templates");
  await page.setViewportSize({ width: 390, height: 830 });
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).resolves.toBe(true);
  await shot("templates-mobile");
  await web.getByTitle("Edit").click();
  await expect(modal.evaluate((e) => e.scrollWidth <= e.clientWidth)).resolves.toBe(true);
  await page.screenshot({ path: info.outputPath("template-edit-mobile.png") });
  await action("Cancel").click();
  await page.setViewportSize({ width: 1280, height: 720 });
  const dl = page.waitForEvent("download");
  await web.getByTitle("Export JSON").click();
  const bytes = await readFile(await (await dl).path());
  expect(bytes.toString()).not.toContain("Northwind");
  const payload = {
    op: "save",
    id: crypto.randomUUID(),
    version: 0,
    data: { ...JSON.parse(bytes.toString()).template, name: "Unsafe", findings: [] },
  };
  const invalid = await page.request.post("/api?action=report-template", {
    headers: { "x-kira": "1" },
    data: payload,
  });
  expect(invalid.status()).toBe(400);
  const upload = async (buffer: Buffer) =>
    page
      .locator("input[type=file]")
      .setInputFiles({ name: "import.json", mimeType: "application/json", buffer });
  await upload(Buffer.from("{}"));
  await expect(page.locator(".template-manager").getByRole("alert")).toContainText(
    "Invalid template",
  );
  await upload(bytes);
  await expect(field("Template name")).toHaveValue("Web application copy");
  await action("Save template").click();
  await expect(card("Web application copy")).toBeVisible();
  await button("Reports").click();
  await button("New report").first().click();
  await expect(
    modal.getByRole("combobox", { name: "Report template" }).locator("option:checked"),
  ).toContainText("Web application · Default");
  await modal.getByRole("button", { name: /Bug bounty Single submission/ }).click();
  await expect(modal.getByRole("combobox", { name: "Submission format" })).toHaveValue("HackerOne");
  await modal.getByRole("button", { name: /Pentest Client assessment/ }).click();
  await field("Report title").fill("Snapshot check");
  await action("Create report").click();
  await button("All reports").click();
  await open();
  await web.getByTitle("Edit").click();
  await field("Template name").fill("Renamed");
  await field("Methodology starter text").fill("A newer revision.");
  await action("Save template").click();
  await card("Renamed").getByTitle("Delete").click();
  await action("Delete template").click();
  await expect(card("Renamed")).toHaveCount(0);
  await expect(card("Pentest").getByTitle("Current default")).toBeVisible();
  const state = await snapshot();
  const doc = state.records?.find((r) => r.doc.title === "Snapshot check")?.doc;
  expect(doc?.method).toEqual("Review the agreed test scope.");
  expect(doc?.theme).toBe("Midnight");
  expect(state.catalog?.custom).toHaveLength(2);
  expect(state.catalog?.defaults.Bounty).not.toBe("bounty");
  await card("Retest").getByTitle("Preview").click();
  await expect(modal).toContainText("Verification results");
  await action("Use template").click();
  await expect(modal.getByRole("combobox", { name: "Report template" })).toHaveValue("retest");
}
