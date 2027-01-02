import { expect, type Page } from "@playwright/test";

// Check real hit boxes, including buttons whose text disappears on narrow screens.
export async function checkIcons(page: Page) {
  const problems = await page.evaluate(() => {
    const errors: string[] = [];
    for (const button of document.querySelectorAll("button")) {
      const icon = button.querySelector(":scope > svg.lucide");
      // biome-ignore lint/performance/useDomNodeTextContent: Only visible labels count at this viewport.
      if (!icon || button.innerText.trim() || !icon.getClientRects().length) continue;
      const box = button.getBoundingClientRect(),
        glyph = icon.getBoundingClientRect();
      const label = button.getAttribute("aria-label")?.trim();
      if (!label) errors.push("Missing label: " + button.outerHTML.slice(0, 140));
      if (box.width < 24 || box.height < 24) errors.push(label + " target too small");
      if (
        Math.abs(box.left + box.right - glyph.left - glyph.right) > 2 ||
        Math.abs(box.top + box.bottom - glyph.top - glyph.bottom) > 2
      )
        errors.push(label + " off center");
    }
    for (const icon of document.querySelectorAll(".search > svg, .template-filter label > svg")) {
      const input = icon.parentElement?.querySelector("input");
      if (!input || !icon.getClientRects().length) continue;
      const field = input.getBoundingClientRect(),
        glyph = icon.getBoundingClientRect();
      if (
        Math.abs(field.top + field.bottom - glyph.top - glyph.bottom) > 2 ||
        glyph.right >= field.left + parseFloat(getComputedStyle(input).paddingLeft)
      )
        errors.push("Search icon alignment");
    }
    return errors;
  });
  expect(problems).toEqual([]);
}
