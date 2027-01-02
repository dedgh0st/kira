import { checkIcons } from "./icon-check";
import { expect, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { readFile } from "node:fs/promises";

export async function libraryFlow(page: Page, visitor: APIRequestContext, info: TestInfo) {
  const modal = page.getByRole("dialog");
  const button = (name: string) => modal.getByRole("button", { name, exact: true });
  const label = (name: string) => modal.getByLabel(name, { exact: true });
  const library = () => page.getByRole("button", { name: "Finding library", exact: true }).click();
  const file = (data: object) =>
    modal.locator('input[type="file"]').setInputFiles({
      name: "library.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  const post = (client: APIRequestContext, action: string, data: object = {}) =>
    client.post("/api?action=" + action, { headers: { "x-kira": "1" }, data });
  const bundle = JSON.parse(await readFile("docs/example-findings.json", "utf8"));
  for (const action of ["library", "import-library", "template", "remove-template"])
    expect((await post(visitor, action, bundle)).status()).toBe(401);
  const wrong = {
    ...bundle,
    templates: [...bundle.templates, { title: "Private", asset: "example.test" }],
  };
  expect((await post(page.request, "import-library", wrong)).status()).toBe(400);
  expect(await (await post(page.request, "library")).json()).toEqual([]);
  await library();
  await button("New template").click();
  await label("Title").fill("Session lifetime");
  await label("Category").fill("Authentication");
  await modal
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("A session stays active past the configured idle limit.");
  await button("Save template").click();
  await expect(button("Insert")).toBeVisible();
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("action=import-library")) requests.push(req.url());
  });
  await file(wrong);
  await expect(modal.getByRole("alert")).toContainText("Kira finding library");
  await file(bundle);
  await expect(modal).toContainText("2 selected");
  await expect(label("Select Session lifetime")).toBeDisabled();
  await expect(button("Import selected")).toBeDisabled();
  await modal.locator("summary").filter({ hasText: "Incomplete audit history" }).click();
  await page.screenshot({ path: info.outputPath("library-import.png") });
  expect(requests).toHaveLength(0);
  await modal.getByLabel(/I checked the selected/).check();
  await label("Select Missing review date").uncheck();
  await expect(button("Import selected")).toBeDisabled();
  await label("Select Missing review date").check();
  await modal.getByLabel(/I checked the selected/).check();
  await button("Import selected").click();
  await expect(button("Insert")).toHaveCount(3);
  expect(requests).toHaveLength(1);
  await button("Close").click();
  await library();
  await expect(button("Insert")).toHaveCount(3);
  await checkIcons(page);
  await page.screenshot({ path: info.outputPath("library.png") });
  await page.setViewportSize({ width: 390, height: 830 });
  await checkIcons(page);
  await page.screenshot({ path: info.outputPath("library-mobile.png") });
  expect(
    await modal.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        Array.from(el.querySelectorAll(".library-body,.library-entry")).every(
          (child) => child.scrollWidth <= child.clientWidth,
        ),
    ),
  ).toBeTruthy();
  await label("Filter by category").selectOption({ label: "Logging" });
  await expect(button("Insert")).toHaveCount(1);
  await label("Search finding templates").fill("IDLE limit");
  await expect(modal).toContainText("No matching templates");
  await label("Filter by category").selectOption({ label: "All categories" });
  await expect(button("Insert")).toHaveCount(1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await button("Export").click();
  await expect(modal).toContainText("1 selected");
  await expect(button("Download JSON")).toBeDisabled();
  await modal.getByLabel(/I checked the selected/).check();
  const download = page.waitForEvent("download");
  await button("Download JSON").click();
  const exported = await download;
  const dest = info.outputPath(exported.suggestedFilename());
  await exported.saveAs(dest);
  const parsed = JSON.parse(await readFile(dest, "utf8"));
  expect(parsed.templates).toHaveLength(1);
  expect(Object.keys(parsed.templates[0]).sort()).toEqual([
    "category",
    "description",
    "impact",
    "refs",
    "remediation",
    "title",
  ]);
  expect(JSON.stringify(parsed)).toContain("configured idle limit");
  await button("Insert").click();
  const title = page.getByRole("textbox", { name: "Finding title", exact: true });
  await expect(title).toHaveValue("Session lifetime");
  await expect(page.getByLabel("Affected assets or endpoints", { exact: true })).toHaveValue("");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await library();
  await modal
    .locator(".library-entry")
    .filter({ hasText: "Session lifetime" })
    .getByRole("button", { name: "Edit" })
    .click();
  await label("Title").fill("Revised session policy");
  await button("Save template").click();
  await expect(modal).toContainText("Revised session policy");
  await button("Close").click();
  await expect(title).toHaveValue("Session lifetime");
}
