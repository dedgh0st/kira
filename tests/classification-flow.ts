import { type Page, type TestInfo, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { unzipSync } from "fflate";

export async function classificationFlow(page: Page, testInfo: TestInfo) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const label = (name: string) => page.getByLabel(name, { exact: true });
  await button("Generate ID").click();
  await expect(label("Finding ID")).toHaveValue(/^KIRA-\d{4}-001$/);
  await label("Finding ID").fill("ORBIT-001");
  await button("Add asset").click();
  await label("Affected asset 2").fill("account.example.test");
  await button("Calculator").click();
  const modal = page.getByRole("dialog");
  const groups = modal.locator("fieldset");
  await expect(button("Apply vector")).toBeDisabled();
  const choose = async (choices: string[]) => {
    for (const [index, name] of choices.entries()) {
      await groups.nth(index).getByRole("button", { name, exact: true }).click();
    }
  };
  await choose([
    "Network",
    "Low",
    "None",
    "None",
    "None",
    "High",
    "High",
    "High",
    "None",
    "None",
    "None",
  ]);
  await expect(modal).toContainText("9.3 · Critical");
  await button("CVSS 3.1").click();
  await choose(["Physical", "Low", "None", "Required", "Unchanged", "High", "None", "None"]);
  await page.screenshot({ path: testInfo.outputPath("calculator.png") });
  await button("Apply vector").click();
  await expect(page.getByRole("combobox", { name: "Severity", exact: true })).toBeDisabled();
  await label("Search CWE").fill("CWE-287");
  await page.getByRole("button", { name: /CWE-287 Improper Authentication/ }).click();
  await expect(page.getByRole("combobox", { name: /OWASP Top 10/ })).toHaveValue("A07");
  await page.getByRole("combobox", { name: "Likelihood" }).selectOption("Low");
  await page.getByRole("combobox", { name: "Business impact" }).selectOption("High");
  await page.screenshot({ path: testInfo.outputPath("classification.png") });
}
export async function submissionFlow(page: Page, testInfo: TestInfo) {
  const chromium = testInfo.project.use.browserName === "chromium";
  if (chromium) await page.context().grantPermissions(["clipboard-write", "clipboard-read"]);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Finding title", { exact: true }).fill("Example reporting issue");
  await page.getByLabel("Steps to reproduce", { exact: true }).fill("Review the sample record.");
  await page
    .getByLabel("Impact", { exact: true })
    .fill("A reviewer could misinterpret the record.");
  await button("Submission preview").click();
  const format = page.getByRole("combobox", { name: "Submission format" });
  const modal = page.getByRole("dialog");
  for (const [name, heading] of [
    ["Responsible disclosure", "Steps to reproduce"],
    ["Bugcrowd", "Proof of concept"],
    ["Intigriti", "Reproduction steps"],
    ["HackerOne", "Steps to reproduce"],
  ]) {
    await format.selectOption(name);
    await expect(modal.getByRole("heading", { name: heading })).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath("bounty.png") });
  await button("Copy Markdown").click();
  const status = modal.getByRole("status");
  if (chromium) await expect(status).toContainText("Copied Markdown");
  else await expect(status).toContainText(/Copied Markdown|copy it manually/);
  await button("Markdown").click();
  const text = await modal.locator("pre").innerText();
  if (chromium) expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const current = (await (await page.request.get("/api")).json()).records.find(
    (r: { doc: { title: string } }) => r.doc.title === "Research note",
  );
  expect(current.doc.platform).toBe("HackerOne");
  const zip = await page.request.post("/api?action=export&id=" + current.doc.id, {
    headers: { "x-kira": "1" },
    data: { version: current.version, format: "zip" },
  });
  expect(zip.status()).toBe(200);
  expect(Buffer.from(unzipSync(await zip.body())["report.md"]).toString()).toBe(text);
  writeFileSync(testInfo.outputPath("bounty.md"), text);
}
