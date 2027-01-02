import { captureLayouts } from "./visual";
import { expect, type Page, type TestInfo } from "@playwright/test";
import type { State } from "@/lib/model";

export async function workspaceFlow(page: Page, testInfo: TestInfo) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const label = (name: string) => page.getByLabel(name, { exact: true });
  const section = (name: string) =>
    page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  const snapshot = async () => (await (await page.request.get("/api")).json()) as State;
  const capture = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(name + ".png"), fullPage: true });
  const account = button("Account menu");
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Documentation" })).toHaveAttribute(
    "href",
    "/docs",
  );
  await page.screenshot({ path: testInfo.outputPath("account.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Toggle navigation").click();
  await account.click();
  await page.getByRole("menuitem", { name: "Security" }).click();
  await expect(button("Security")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Toggle navigation")).toHaveAttribute("aria-expanded", "false");
  if (viewport) await page.setViewportSize(viewport);
  await account.click();
  await page.getByRole("menuitem", { name: "Profile & defaults" }).click();
  await button("Monitoring").click();
  await expect(page.getByRole("heading", { name: "Grafana monitoring" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download dashboard" })).toHaveAttribute(
    "href",
    "/monitoring/kira.json",
  );
  await expect(page.getByText("Off", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/metrics")).status()).toBe(404);
  await captureLayouts(page, testInfo, "monitoring");
  await button("Profile").click();
  await expect(button("Save settings")).toBeDisabled();
  await button("Ocean").click();
  await expect(page.locator(".sample-page")).toHaveCSS("border-left-color", "rgb(32, 100, 173)");
  await button("Reset").click();
  await expect(button("Save settings")).toBeDisabled();
  await label("Company or studio").fill("Eclipse Security");
  await expect(page.locator(".sample-page strong")).toHaveText("Eclipse Security");
  await captureLayouts(page, testInfo, "profile");
  await button("Save settings").click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await section("Clients");
  for (const [kind, name] of [
    ["Client", "Northwind"],
    ["Project", "Cloud services"],
    ["Engagement", "Spring assessment"],
  ]) {
    await button("New " + kind.toLowerCase()).click();
    await label(kind + " name").fill(name);
    if (kind === "Engagement") {
      await label("Assets").fill("console.example.test\naccounts.example.test");
      await label("Internal notes").fill("Private workspace note");
    }
    await button("Create " + kind.toLowerCase()).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  for (const [title, issue, severity] of [
    ["Console review", "Expired invitation still visible", "Low"],
    ["Account review", "Incomplete audit history", "High"],
  ]) {
    await button("New report").click();
    await label("Report title").fill(title);
    await expect(label("Client")).toHaveValue("Northwind");
    await button("Create report").click();
    await page.getByRole("complementary").getByText("Add finding", { exact: true }).click();
    await label("Finding title").fill(issue);
    await page.getByRole("combobox", { name: "Severity", exact: true }).selectOption(severity);
    await button("All reports").click();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
  await expect(page.locator(".reports .report")).toHaveCount(2);
  await capture("engagement");
  const state = await snapshot();
  const engagement = state.entries?.find((x) => x.kind === "Engagement");
  expect(engagement).toBeDefined();
  expect(
    state.records?.filter(
      (x) => x.doc.folderId === engagement?.id && x.doc.brand === "Eclipse Security",
    ),
  ).toHaveLength(2);
  const remove = await page.request.post("/api?action=remove-entry", {
    headers: { "x-kira": "1" },
    data: engagement,
  });
  expect(remove.status()).toEqual(409);
  await button("Findings · 2").click();
  const target = label("Status for Expired invitation still visible");
  await target.selectOption("Retest");
  await expect(target).toHaveValue("Retest");
  await label("Filter status").selectOption("Retest");
  await expect(page.locator(".tracked")).toHaveCount(1);
  await section("Dashboard");
  await page.getByRole("button", { name: /Active engagements 1/ }).click();
  await expect(label("Filter stage")).toHaveValue("Active");
  await section("Dashboard");
  await capture("dashboard");
  await captureLayouts(page, testInfo, "dashboard");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("dashboard-mobile");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await button("Toggle navigation").click();
  await section("Findings");
  await expect(page.locator(".tracked")).toHaveCount(3);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 720 });
  await capture("tracker");
  await page.keyboard.press("Control+k");
  await label("Search workspace").fill("northwind expired");
  await page.keyboard.press("Enter");
  await expect(label("Finding title")).toHaveValue("Expired invitation still visible");
  await expect(target).toHaveValue("Retest");
  await target.selectOption("Accepted Risk");
  await page.keyboard.press("Control+k");
  await label("Search workspace").fill("Spring assessment");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Spring assessment" })).toBeVisible();
  await expect
    .poll(
      async () =>
        (await snapshot()).records?.find((r) => r.doc.title === "Console review")?.doc.findings[0]
          .status,
    )
    .toBe("Accepted Risk");
  const current = (await snapshot()).records?.find((x) => x.doc.title === "Console review");
  if (!current) throw new Error("Missing console review");
  const response = await page.request.post("/api?action=export&id=" + current.doc.id, {
    headers: { "x-kira": "1" },
    data: { version: current.version, format: "zip" },
  });
  const { unzipSync } = await import("fflate");
  const md = Buffer.from(unzipSync(await response.body())["report.md"]).toString();
  expect(md).toContain("Accepted Risk");
  expect(md).not.toContain("Private workspace note");
  expect(md).not.toContain("accounts.example.test");
  await page.getByTitle("Archive report").first().click();
  await expect(page.locator(".report")).toHaveCount(1);
  await section("Archive");
  await button("Restore").click();
  await expect(page.locator(".report")).toHaveCount(0);
  await section("Clients");
  await page.getByText("Northwind", { exact: true }).click();
  await expect(button("Reports · 2")).toBeVisible();
}
