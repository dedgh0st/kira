import { captureLayouts } from "./visual";
import { checkIcons } from "./icon-check";
import { expect, type Page, type TestInfo } from "@playwright/test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";

async function sample() {
  const svg = `<svg width="740" height="436" xmlns="http://www.w3.org/2000/svg">
  <rect width="740" height="436" fill="#f5f7fb"/>
  <rect width="740" height="60" fill="#223052"/>
  <circle fill="#99d8fc" cx="34" cy="30" r="11"/>
  <g font-family="sans-serif" fill="#243252" font-size="16">
  <text x="56" y="36" fill="white" font-size="18" font-weight="bold">Orbit Labs</text>
  <text x="588" y="36" fill="#cddaff">Demo workspace</text>
  <text x="44" y="122" font-weight="bold" font-size="26">Session activity</text>
  <rect x="44" y="155" width="652" height="230" rx="10" fill="white" stroke="#d9dfee"/>
  <g font-size="13" fill="#516289">
  <text x="72" y="193">DEVICE</text><text x="330" y="193">SESSION ID</text><text x="545" y="193">STATUS</text></g>
  <path d="M44 212h652M44 269h652M44 326h652" stroke="#e0e6ef"/>
  <text x="72" y="246">Desktop browser</text><text x="330" y="246">demo-1234</text>
  <rect x="538" y="226" width="86" height="30" rx="15" fill="#dcf6e7"/>
  <text x="558" y="246" fill="#096543">Active</text>
  <text x="72" y="303">Mobile browser</text><text x="330" y="303">demo-5678</text>
  <text x="552" y="303" fill="#71809c">Expired</text>
  <text x="72" y="360">Tablet browser</text><text x="330" y="360">demo-9012</text>
  <text x="552" y="360" fill="#71809c">Expired</text>
  </g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function studioFlow(page: Page, info: TestInfo) {
  const dialog = page.locator("dialog.studio");
  const button = (name: string) => dialog.getByRole("button", { name, exact: true });
  const canvas = dialog.locator("canvas");
  const label = (n: number) => page.getByLabel("Figure 1." + n, { exact: true });
  const file = await sample();
  const input = page.locator("input[type=file]");
  const uploads: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("action=image")) uploads.push(req.url());
  });
  const field = page.getByLabel("Steps to reproduce", { exact: true });
  for (const kind of ["paste", "drop"]) {
    await field.evaluate(
      (el, { kind, png }) => {
        const data = new DataTransfer();
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
        for (const name of ["private-a.png", "private-b.png"])
          data.items.add(new File([bytes], name, { type: "image/png" }));
        const init = { bubbles: true, cancelable: true };
        el.dispatchEvent(
          kind === "paste"
            ? new ClipboardEvent(kind, { ...init, clipboardData: data })
            : new DragEvent(kind, { ...init, dataTransfer: data }),
        );
      },
      { kind, png: file.toString("base64") },
    );
    await expect(dialog).toContainText("1 / 2");
    await button("Cancel").click();
    await expect(dialog).toHaveCount(0);
    await expect(field).toHaveText("Review the sample record.");
    expect(uploads).toHaveLength(0);
  }
  await input.setInputFiles(
    ["first", "second", "last"].map((n) => ({
      name: n + ".png",
      mimeType: "image/png",
      buffer: file,
    })),
  );
  await expect(dialog).toContainText("1 / 3");
  const draw = async (tool: string, x: number, y: number, w = 0, h = 0) => {
    await button(tool).click();
    const r = await canvas.boundingBox();
    if (!r) throw Error("No canvas");
    const move = (a: number, b: number) =>
      page.mouse.move(r.x + (a * r.width) / 740, r.y + (b * r.height) / 436, { steps: 3 });
    await move(x, y);
    await page.mouse.down();
    await move(x + w, y + h);
    await page.mouse.up();
  };
  await draw("Line", 140, 80, 50, 10);
  await draw("Select", 160, 85, 20, 15);
  await expect(dialog.locator(".selection")).toHaveCount(1);
  await draw("Select", 210, 105, 50, 40);
  await expect
    .poll(async () => (await dialog.locator(".selection").boundingBox())?.height)
    .toBeGreaterThan(34);
  await page.keyboard.press("Delete");
  await expect(dialog).toContainText("0 objects");
  await draw("Pen", 55, 170, 110, 60);
  await draw("Ellipse", 300, 215, 180, 60);
  await draw("Spotlight", 310, 210, 255, 80);
  await draw("Magnify", 505, 205, 142, 75);
  await draw("Blur", 305, 220, 140, 42);
  await dialog.getByRole("slider", { name: "Blur radius" }).press("ArrowRight");
  await expect(dialog).toContainText("11 px");
  await expect(dialog).toContainText("Use Redact");
  await button("Skip").click();
  await expect(dialog).toContainText("2 / 3");
  await expect(dialog).toContainText("0 objects");
  await draw("Redact", 319, 228, 129, 26);
  await draw("Highlight", 66, 228, 148, 26);
  await draw("Rectangle", 529, 219, 103, 43);
  await draw("Arrow", 479, 142, 72, 67);
  await draw("Number", 36, 240);
  await draw("Number", 665, 240);
  await draw("Text", 348, 103);
  const text = dialog.getByLabel("Label text");
  await text.fill("Still active!");
  await text.press("Backspace");
  await expect(text).toHaveValue("Still active");
  await canvas.focus();
  await page.keyboard.press("r");
  await expect(button("Rectangle")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(1, 1);
  await checkIcons(page);
  await page.screenshot({ path: info.outputPath("studio.png") });
  await captureLayouts(page, info, "studio");
  await page.setViewportSize({ width: 390, height: 830 });
  await expect.poll(async () => (await canvas.boundingBox())?.width).toBeLessThan(390);
  await checkIcons(page);
  await page.screenshot({ path: info.outputPath("studio-mobile.png") });
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await button("Redact").click();
  await expect(button("Redact")).toBeInViewport();
  await button("Preview").click();
  await expect(button("Apply")).toBeInViewport();
  await button("Edit").click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await draw("Crop", 20, 60, 700, 344);
  const width = () => canvas.evaluate((el) => (el as HTMLCanvasElement).width);
  await expect.poll(width).toBeLessThan(710);
  await page.keyboard.press("Control+z");
  await expect.poll(width).toBe(740);
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(width).toBeLessThan(710);
  await button("Preview").click();
  expect(uploads).toHaveLength(0);
  const preview = await canvas.evaluate(
    (el) => (el as HTMLCanvasElement).toDataURL().split(",")[1],
  );
  await button("Apply").click();
  await expect(dialog).toContainText("3 / 3");
  expect(uploads).toHaveLength(1);
  await draw("Blur", 318, 226, 132, 34);
  await button("Preview").click();
  await button("Apply").click();
  await expect(dialog).toHaveCount(0);
  expect(uploads).toHaveLength(2);
  await label(1).fill("Review the status");
  await label(2).fill("Second screenshot");
  const cards = page.locator(".figure-card");
  await cards.first().getByTitle("Drag to reorder").dragTo(cards.last().locator("img"));
  await expect(label(2)).toHaveValue("Review the status");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View Figure 1.1" }).click();
  const viewer = page.getByRole("dialog", { name: "Evidence viewer" });
  await viewer.press("ArrowRight");
  await expect(viewer).toContainText("Review the status");
  const dl = page.waitForEvent("download");
  await viewer.getByRole("link", { name: "Download PNG" }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toBe("Figure-1.2.png");
  const pixels = (png: Buffer) => sharp(png).removeAlpha().raw().toBuffer();
  expect(
    (await pixels(await readFile(await download.path()))).equals(
      await pixels(Buffer.from(preview, "base64")),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await cards.last().getByRole("button", { name: "Edit image" }).click();
  await expect(dialog).toContainText("0 objects");
  await button("Cancel").click();
  await expect(label(2)).toHaveValue("Review the status");
  expect(uploads).toHaveLength(2);
}
