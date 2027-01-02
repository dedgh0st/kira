import { captureLayouts } from "./visual";
import { expect, type Page, type TestInfo, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { RecordData } from "@/lib/model";

export async function reviewFlow(
  page: Page,
  info: TestInfo,
  visitor: APIRequestContext,
  old: RecordData,
) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const textbox = (name: string) => page.getByRole("textbox", { name, exact: true });
  const review = () => button("Review & export").click();
  const modal = page.getByRole("dialog");
  const compare = () => button("Compare versions").click();
  const saved = () => expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const snapshot = "/api?action=snapshot&id=" + old.doc.id + "&version=" + old.version;
  expect((await visitor.get(snapshot)).status()).toBe(401);
  expect((await page.request.get(snapshot.replace(old.doc.id, randomUUID()))).status()).toBe(404);
  const res = await page.request.get(snapshot);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect((await res.json()).findings[0].id).toBe(old.doc.findings[0].id);
  await button("Inactive sessions remain open").click();
  await textbox("Impact").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await expect(textbox("Impact")).toHaveText("");
  await saved();
  await button("Report design").click();
  await textbox("Footer").fill("{{unknown.variable}}");
  await review();
  await expect(button("Finalize version")).toBeDisabled();
  await page.screenshot({ path: info.outputPath("review-checks.png") });
  await captureLayouts(page, info, "review");
  await modal.getByRole("button", { name: /Footer.*Unresolved placeholder/ }).click();
  await expect(textbox("Footer")).toBeFocused();
  await textbox("Footer").fill("Private copy");
  await review();
  await button("F1 · Impact").click();
  await expect(textbox("Impact")).toBeFocused();
  await textbox("Impact").fill("Idle sessions are now restricted to managed devices.");
  await saved();
  await review();
  await page.route(
    "**/api?action=snapshot**",
    (route) => route.fulfill({ status: 503, json: { error: "Try again" } }),
    { times: 1 },
  );
  await compare();
  await expect(modal.getByRole("alert")).toContainText("Try again");
  await button("Retry").click();
  await expect(modal.locator(".change-pair")).toContainText(["Idle sessions are now restricted"]);
  await button("Retest against v" + old.version).click();
  const result = page.getByRole("combobox", { name: "Result", exact: true });
  await expect(result).toBeFocused();
  await result.selectOption("Partial");
  await textbox("Notes").fill("Timeout still exceeds policy on unmanaged devices.");
  await saved();
  await button("Against v" + old.version).click();
  await expect(modal).toContainText("Partial");
  await expect(modal).toContainText("Against v" + old.version);
  await page.screenshot({ path: info.outputPath("comparison.png") });
  await page.setViewportSize({ width: 390, height: 830 });
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await page.screenshot({ path: info.outputPath("comparison-mobile.png") });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press("Escape");
  await review();
  await modal.getByRole("checkbox").check();
  await button("Finalize version").click();
  await expect(modal.getByRole("link", { name: "PDF", exact: true })).toHaveCount(2, {
    timeout: 15000,
  });
  await expect(button("Compare versions")).toBeEnabled();
  await button("Close").click();
  await button("Add retest").click();
  await textbox("Notes").last().fill("Follow-up scheduled.");
  await saved();
  await review();
  await compare();
  const select = modal.getByRole("combobox", { name: "Compare with" });
  await select.selectOption({ index: 1 });
  await expect(modal).toContainText("Timeout still exceeds policy");
  await expect(modal).not.toContainText("Follow-up scheduled.");
  await expect(modal.getByRole("button", { name: /Retest against/ })).toHaveCount(0);
  await select.selectOption("0");
  await expect(modal).toContainText("Follow-up scheduled.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Review & export" })).toBeVisible();
  await button("Close").click();
  const rows: RecordData[] = (await (await page.request.get("/api")).json()).records;
  const item = rows.find((x) => x.doc.id === old.doc.id);
  expect(item?.doc.findings[0].retests).toHaveLength(2);
  expect(item?.doc.findings[0].retests[0].baseline).toBe(old.version);
  expect(item?.doc.findings[0].status).toBe(old.doc.findings[0].status);
}
