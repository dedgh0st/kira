import { expect, type Page, type TestInfo } from "@playwright/test";

export async function captureLayouts(page: Page, info: TestInfo, name: string) {
  if (!process.env.KIRA_VISUAL) return;
  const original = page.viewportSize();
  if (!original) throw Error("A viewport is required");
  const scroll = await page.evaluate(() => window.scrollY);
  try {
    // A 1280 × 900 browser at 200% has a 640 × 450 CSS layout viewport.
    for (const [view, width, height] of [
      ["desktop", 1280, 900],
      ["tablet", 820, 1024],
      ["mobile", 390, 844],
      ["zoom", 640, 450],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        await Promise.allSettled(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations === 1)
            .map((a) => a.finished),
        );
      });
      await page.screenshot({ path: info.outputPath("layout-" + name + "-" + view + ".png") });
      const overflow = await page.evaluate(() => {
        const main = document.querySelector("dialog[open]") ?? document.documentElement;
        return main.scrollWidth - main.clientWidth;
      });
      expect.soft(overflow, name + " / " + view).toBeLessThanOrEqual(1);
    }
  } finally {
    await page.setViewportSize(original);
    await page.evaluate((y) => scrollTo(0, y), scroll);
  }
}

export async function checkKeyboard(page: Page) {
  const open = page.getByRole("button", { name: "Review & export", exact: true });
  const modal = page.getByRole("dialog");
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(modal).toBeVisible();
    await expect(modal.getByTitle("Close", { exact: true })).toBeFocused();
    expect(await modal.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await page.keyboard.press("Tab");
    expect(await modal.evaluate((el) => el.contains(document.activeElement))).toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}
