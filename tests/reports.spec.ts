import { captureLayouts, checkKeyboard } from "./visual";
import { checkIcons } from "./icon-check";
import { libraryFlow } from "./library-flow";
import { reviewFlow } from "./review-flow";
import { maintenanceFlow } from "./maintenance-flow";
import { templateFlow } from "./template-flow";
import { studioFlow } from "./studio-flow";
import { classificationFlow, submissionFlow } from "./classification-flow";
import { workspaceFlow } from "./workspace-flow";
import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { randomUUID } from "node:crypto";
test("owner, local evidence editing, exports, versions and access boundaries", async ({
  page,
  request,
}, testInfo) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const label = (name: string) => page.getByLabel(name, { exact: true });
  const screenshot = async (name: string) =>
    page.screenshot({ path: testInfo.outputPath(name + ".png") });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(button("Create workspace")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await screenshot("setup");
  const password = randomUUID();
  await label("Display name").fill("Tester");
  const docs = await page.request.get("/docs?report=private", { maxRedirects: 0 });
  expect(docs.status()).toBe(307);
  expect(docs.headers().location).toBe("https://docs.kira.andrewvirya.me/");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(label("Password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await label("Password").fill(password);
  await button("Create workspace").click();
  await expect(button("Create example")).toBeVisible();
  await screenshot("home");
  const post = (action: string, data: unknown) =>
    page.request.post("/api?action=" + action, {
      headers: { "x-kira": "1" },
      data: data as object,
    });
  expect((await post("setup", { password, name: "Other" })).status()).toBe(403);
  expect(
    (
      await request.post("/api?action=report-template", {
        headers: { "x-kira": "1" },
        data: { op: "default", id: "retest", version: 0 },
      })
    ).status(),
  ).toBe(401);
  await button("Create example").click();
  await button("Inactive sessions remain open").click();
  await checkKeyboard(page);
  await classificationFlow(page, testInfo);
  await label("Description").click();
  await page.keyboard.press("Control+a");
  await page
    .getByRole("group", { name: "Description formatting" })
    .getByRole("button", { name: "Bold" })
    .click();
  await checkIcons(page);
  await screenshot("finding");
  await captureLayouts(page, testInfo, "editor");
  await button("Report design").click();
  await button("Midnight").click();
  await screenshot("covers");
  await label("Header").fill("Orbit Labs assessment");
  await label("Footer").fill("Private copy");
  await label("Document ID").fill("TEST-04");
  await page
    .getByRole("textbox", { name: "Revision note", exact: true })
    .fill("First reviewed issue");
  await label("Watermark").fill("SAMPLE");
  const logo = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "#007765" },
  })
    .png()
    .toBuffer();
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: logo });
  await page.getByRole("dialog").getByRole("button", { name: "Preview", exact: true }).click();
  await button("Apply").click();
  await expect(page.getByAltText("Current logo")).toBeVisible();
  await button("Add section").click();
  await label("Section 9 title").fill("Appendix");
  await checkIcons(page);
  await screenshot("design");
  await button("Overview").click();
  await label("Appendix").click();
  await page
    .getByRole("group", { name: "Appendix formatting" })
    .getByRole("button", { name: "Insert table" })
    .click();
  await label("Appendix").locator("th").first().click();
  await page.keyboard.type("Review date");
  await button("Preview").click();
  await expect(page.locator(".paper th").first()).toContainText("Review date");
  await expect(page.locator(".paper strong").filter({ hasText: "The portal keeps" })).toBeVisible();
  await button("Inactive sessions remain open").click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const draft = (await (await page.request.get("/api")).json()).records[0];
  const events: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") events.push(r.url());
  });
  const canvas = page.locator("canvas");
  const upload = async (color: string) => {
    const marker = await sharp({
      create: { width: 25, height: 20, channels: 3, background: color },
    })
      .png()
      .toBuffer();
    const png = await sharp({
      create: { width: 360, height: 180, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: marker, left: 90, top: 60 }])
      .withMetadata()
      .png()
      .toBuffer();
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "private.png", mimeType: "image/png", buffer: png });
    await expect(canvas).toBeVisible();
  };
  await upload("blue");
  await button("Cancel").click();
  expect(events).toEqual([]);
  const draw = async (name: string, x: number, y: number, w: number, h: number) => {
    await button(name).click();
    const rect = await canvas.boundingBox();
    if (!rect) throw Error("Missing canvas");
    const at = (n: number, len: number, dim: number) => (n * len) / dim;
    await page.mouse.move(rect.x + at(x, rect.width, 360), rect.y + at(y, rect.height, 180));
    await page.mouse.down();
    await page.mouse.move(
      rect.x + at(x + w, rect.width, 360),
      rect.y + at(y + h, rect.height, 180),
      { steps: 4 },
    );
    await page.mouse.up();
  };
  async function redact(color: string) {
    await upload(color);
    await page.getByTitle("Zoom in").click();
    await draw("Magnify", 35, 25, 145, 95);
    await draw("Pixelate", 45, 40, 150, 70);
    await draw("Redact", 75, 45, 60, 50);
    await draw("Blur", 60, 30, 100, 85);
    await draw("Rectangle", 180, 25, 80, 70);
    await draw("Arrow", 310, 70, -40, -12);
    await page.getByRole("dialog").getByTitle("Undo").click();
    await page.getByRole("dialog").getByTitle("Redo").click();
    await page.getByRole("dialog").getByRole("button", { name: "Preview", exact: true }).click();
    return canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  }
  const a = await redact("blue");
  await button("Cancel").click();
  const b = await redact("red");
  expect(a === b).toBeTruthy();
  await screenshot("editor");
  expect(events).toEqual([]);
  await button("Apply").click();
  await expect(label("Figure 1.1")).toBeVisible();
  await button("Overview").click();
  await button("Review & export").click();
  await button("F1 · Image 1 needs a privacy review").click();
  await expect(page.getByRole("checkbox")).toBeFocused();
  await label("Figure 1.1").fill("Masked test screenshot");
  await page.getByRole("checkbox").check();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const record = (await (await page.request.get("/api")).json()).records[0];
  expect((await post("save", draft)).status()).toBe(409);
  const url = "/api?action=image&id=" + record.doc.findings[0].pictures[0].id;
  expect((await request.get(url)).status()).toBe(401);
  const bytes = await (await page.request.get(url)).body();
  const meta = await sharp(bytes).metadata();
  expect(meta.exif).toBeUndefined();
  const rgb = await sharp(bytes)
    .extract({ left: 90, top: 60, width: 25, height: 20 })
    .raw()
    .toBuffer();
  expect(rgb.every((v) => v === 0)).toBeTruthy();
  await page.reload();
  await page.getByText("Customer portal assessment", { exact: true }).click();
  await button("Inactive sessions remain open").click();
  await expect(label("Figure 1.1")).toHaveValue("Masked test screenshot");
  await button("Review & export").click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await button("Finalize version").click();
  await expect(page.getByRole("link", { name: "PDF" })).toBeVisible({ timeout: 15000 });
  const endpoint =
    "/api?action=download&id=" + record.doc.id + "&version=" + record.version + "&format=";
  const get = async (format: string) => (await page.request.get(endpoint + format)).body();
  const unconfirmed = await page.request.post("/api?action=final&id=" + record.doc.id, {
    headers: { "x-kira": "1" },
    data: { version: record.version, format: "pdf", reviewed: "true" },
  });
  expect(unconfirmed.status()).toBe(400);
  const initial = await get("pdf");
  expect(initial.subarray(0, 4).toString()).toBe("%PDF");
  writeFileSync(testInfo.outputPath("report.pdf"), initial);
  const docx = await get("docx");
  writeFileSync(testInfo.outputPath("report.docx"), docx);
  const doc = unzipSync(docx);
  expect(doc["word/charts/chart1.xml"]).toBeDefined();
  const pageParts = Object.entries(doc)
    .filter(([k]) => /word\/(header|footer)\d+.xml/.test(k))
    .map(([, data]) => Buffer.from(data).toString())
    .join(" ");
  for (const value of ["Private copy", "Orbit Labs assessment", "SAMPLE", "NUMPAGES"])
    expect(pageParts).toContain(value);
  const xml = Buffer.from(doc["word/document.xml"]).toString();
  expect(
    Object.keys(doc).filter((k) => k.startsWith("word/media/") && k.endsWith(".png")),
  ).toHaveLength(2);
  expect(xml).toContain("Masked test screenshot");
  expect(xml).toContain("Remediation");
  for (const value of [
    "Risk assessment matrix",
    "ORBIT-001",
    "account.example.test",
    "CWE-287",
    "A07:2025",
    "First reviewed issue",
  ])
    expect(xml).toContain(value);
  expect(xml).not.toContain(record.doc.findings[0].id);
  expect(xml).toContain("Review date");
  expect(xml).toContain("<w:tbl>");
  expect(xml).toContain("w:anchor=");
  const md = Buffer.from(unzipSync(await get("zip"))["report.md"]).toString();
  expect(md).toContain("**The portal keeps");
  expect(md).toContain("| Review date");
  expect(Buffer.from(unzipSync(await get("zip"))["evidence/1-1.png"]).equals(bytes)).toBeTruthy();
  await page.getByTitle("Close", { exact: true }).click();
  await page.getByRole("textbox", { name: "Impact", exact: true }).fill("New revision");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(initial.equals(await get("pdf"))).toBeTruthy();
  await button("Report design").click();
  await page.getByRole("textbox", { name: "Revision note", exact: true }).fill("Second revision");
  await button("Preview").click();
  await expect(page.locator(".paper")).toContainText("First reviewed issue");
  await expect(page.locator(".paper")).toContainText("Second revision");
  await reviewFlow(page, testInfo, request, record);
  expect(initial.equals(await get("pdf"))).toBeTruthy();
  await button("All reports").click();
  await workspaceFlow(page, testInfo);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByTitle("Sign out").click();
  await expect(button("Sign in")).toBeVisible();
  expect(await (await page.request.get("/api")).json()).toEqual({ setup: false });
  expect((await page.request.get(endpoint + "pdf")).status()).toBe(401);
  await label("Password").fill(password);
  await button("Sign in").click();
  await button("New report").first().click();
  await page.getByRole("button", { name: /Bug bounty Single submission/ }).click();
  await label("Report title").fill("Research note");
  await button("Create report").click();
  await expect(label("Expected behavior")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 830 });
  await checkIcons(page);
  await screenshot("mobile");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 720 });
  await submissionFlow(page, testInfo);
  await studioFlow(page, testInfo);
  await libraryFlow(page, request, testInfo);
  await templateFlow(page, testInfo);
  await maintenanceFlow(page, request, password, testInfo);
  expect(errors).toEqual([]);
});
