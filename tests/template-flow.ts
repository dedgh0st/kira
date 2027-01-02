import { captureLayouts } from "./visual";
import { checkIcons } from "./icon-check";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { unzipSync } from "fflate";
import { writeFile, readFile } from "node:fs/promises";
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
  await field("Cover title").fill("Assessment for ");
  await modal
    .getByRole("combobox", { name: "Insert variable in Cover title" })
    .selectOption("client.name");
  await field("Subtitle").fill("{{report.title}} · {{report.date}}");
  await field("Confidentiality notice").fill("Private report prepared for {{client.name}}.");
  await modal.getByRole("combobox", { name: "Typeface" }).selectOption("Liberation Serif");
  await modal.getByRole("combobox", { name: "Body size" }).selectOption("12");
  await modal.getByRole("combobox", { name: "left margin" }).selectOption("25");
  await field("Header").fill("{{client.name}} / {{findings.total}} findings");
  await expect(modal.locator(".builder-live")).toContainText("Assessment for Orbit Labs");
  await field("Cover title").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath("visual-builder.png") });
  await captureLayouts(page, info, "builder");
  await field("Executive summary starter text").fill("High severity findings · {{findings.high}}");
  await field("Scope starter text").fill("Public customer portal");
  await field("Methodology starter text").fill("Review the agreed test scope.");
  await modal.getByTitle("Drag Scope", { exact: true }).dragTo(field("Section 1 title"));
  await expect(field("Section 1 title")).toHaveValue("Scope");
  await field("New page before Methodology").check();
  await modal.getByTitle("Hide Limitations").click();
  await checkIcons(page);
  await page.screenshot({ path: info.outputPath("sections-builder.png") });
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
  await checkIcons(page);
  await shot("templates");
  await page.setViewportSize({ width: 390, height: 830 });
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).resolves.toBe(true);
  await checkIcons(page);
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
  await field("Report title").fill("Customer portal assessment sample");
  await field("Client").fill("Atlas Labs");
  await action("Create report").click();
  await button("Preview").click();
  await expect(page.locator(".paper")).toContainText("Assessment for Atlas Labs");
  await expect(page.locator(".paper")).toContainText("High severity findings · 0");
  const add = page.getByRole("complementary").getByText("Add finding", { exact: true });
  await add.click();
  await page.getByLabel("Finding title", { exact: true }).fill("Session review");
  await page
    .getByLabel("Description", { exact: true })
    .fill("The sample portal keeps idle sessions active beyond the agreed timeout.");
  await page
    .getByLabel("Impact", { exact: true })
    .fill("An unattended session may expose private account details.");
  await page
    .getByLabel("Remediation", { exact: true })
    .fill("Enforce the agreed inactivity timeout and verify it during retest.");
  await page.getByRole("combobox", { name: "Severity", exact: true }).selectOption("High");
  await add.click();
  await page.getByLabel("Finding title", { exact: true }).fill("Access review");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Account reviews did not document the last sign-in date.");
  await page.getByLabel("Impact", { exact: true }).fill("Reviewers may miss dormant accounts.");
  await page
    .getByLabel("Remediation", { exact: true })
    .fill("Include the last sign-in date in quarterly access reviews.");
  await page.getByRole("combobox", { name: "Severity", exact: true }).selectOption("Low");
  await page.getByRole("combobox", { name: "Related findings" }).selectOption({ index: 1 });
  await page.getByTitle("Move up", { exact: true }).click();
  await button("Preview").click();
  await expect(page.locator(".paper")).toContainText("High severity findings · 1");
  await expect(page.locator(".paper a[href='#finding1']")).toContainText("Session review");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const sample = (await snapshot()).records?.find(
    (r) => r.doc.title === "Customer portal assessment sample",
  );
  if (!sample) throw Error("Missing sample");
  for (const format of ["docx", "pdf", "zip"]) {
    const res = await page.request.post("/api?action=export&id=" + sample.doc.id, {
      headers: { "x-kira": "1" },
      data: { format, version: sample.version },
    });
    expect(res.status()).toBe(200);
    const buffer = await res.body();
    await writeFile(info.outputPath("custom." + format), buffer);
    if (format === "docx") {
      const xml = Buffer.from(unzipSync(buffer)["word/document.xml"]).toString();
      for (const part of [
        "Private report prepared for Atlas Labs.",
        "Assessment for Atlas Labs",
        "High severity findings · 1",
        "Liberation Serif",
        "PAGEREF",
        'w:anchor="finding1"',
        'w:left="1420"',
      ])
        expect(xml).toContain(part);
      expect(xml).not.toContain("{{");
    }
    if (format === "zip") {
      const md = Buffer.from(unzipSync(buffer)["report.md"]).toString();
      expect(md).toContain("Related finding");
      expect(md.indexOf("## Scope")).toBeLessThan(md.indexOf("## Executive summary"));
      expect(md).not.toContain("{{");
    }
  }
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
  const doc = state.records?.find((r) => r.doc.title === "Customer portal assessment sample")?.doc;
  expect(doc?.method).toEqual("Review the agreed test scope.");
  expect(doc?.theme).toBe("Midnight");
  expect(state.catalog?.custom).toHaveLength(2);
  expect(state.catalog?.defaults.Bounty).not.toBe("bounty");
  await card("Retest").getByTitle("Preview").click();
  await expect(modal).toContainText("Verification results");
  await action("Use template").click();
  await expect(modal.getByRole("combobox", { name: "Report template" })).toHaveValue("retest");
}
