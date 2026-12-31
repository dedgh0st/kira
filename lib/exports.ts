import pdf from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Content } from "pdfmake";
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from "docx";
import { strToU8, zipSync } from "fflate";
import { details, distribution, markdown, rating, sections, type Report } from "./model";
pdf.addVirtualFileSystem(fonts);
type Picture = { bytes: Uint8Array; w: number; h: number };
export async function render(d: Report, label: string, get: (id: string) => Picture) {
  const content: Content[] = [];
  const children: Paragraph[] = [];
  const files: Record<string, Uint8Array> = { "report.md": strToU8(markdown(d)) };
  function line(s: string, size = 10, heading = false) {
    const color = heading ? d.accent : "#17243C";
    content.push({
      text: s,
      fontSize: size,
      bold: heading,
      color,
      margin: [0, heading ? 12 : 3, 0, 4],
      lineHeight: 1.23,
    });
    children.push(
      new Paragraph({
        heading: heading
          ? size > 18
            ? HeadingLevel.HEADING_1
            : HeadingLevel.HEADING_2
          : undefined,
        spacing: { before: heading ? 160 : 50, after: 60 },
        children: s.split("\n").map(
          (t, i) =>
            new TextRun({
              text: t,
              color: color.slice(1),
              size: 2 * size,
              bold: heading,
              break: i ? 1 : 0,
            }),
        ),
      }),
    );
  }
  line(
    d.brand +
      "   /   " +
      d.classification.toUpperCase() +
      "   /   " +
      d.mode.toUpperCase() +
      "   /   " +
      label,
    10,
    true,
  );
  line(d.title || "Untitled report", 25, true);
  line(
    [d.client, d.author, new Date().toISOString().slice(0, 10)].filter(Boolean).join("   ·   "),
    12,
  );
  for (const [k, v] of sections(d)) {
    line(k, 14, true);
    line(v);
  }
  line("Findings · " + d.findings.length, 16, true);
  if (d.findings.length) line(distribution(d), 11, true);
  for (const [i, f] of d.findings.entries())
    line("F" + (i + 1) + "   " + rating(f) + "   /   " + (f.title || "Untitled"));
  for (const [i, f] of d.findings.entries()) {
    content.push({ text: "", pageBreak: "before" });
    children.push(new Paragraph({ pageBreakBefore: true }));
    line("F" + (i + 1) + "   /   " + f.title, 20, true);
    line(f.id, 8);
    for (const [k, v] of details(f)) {
      line(k, 11, true);
      line(v);
    }
    for (const [j, p] of f.pictures.entries()) {
      const { bytes, w, h } = get(p.id);
      const scale = Math.min(520 / w, 690 / h, 1);
      files[`evidence/${i + 1}-${j + 1}.png`] = bytes;
      content.push({
        image: "data:image/png;base64," + Buffer.from(bytes).toString("base64"),
        fit: [475, 590],
        margin: [0, 15, 0, 2],
      });
      children.push(
        new Paragraph({
          children: [
            new ImageRun({
              type: "png",
              data: bytes,
              transformation: { width: w * scale, height: h * scale },
            }),
          ],
        }),
      );
      line(`Figure ${i + 1}.${j + 1}   ${p.caption}`, 9);
    }
  }
  const buffer = await pdf
    .createPdf({
      pageSize: "A4",
      pageMargins: [52, 52, 52, 58],
      content,
      footer: (page, count) => ({
        text: `${d.brand}     /     ${d.classification}      ·      ${label}                  ${page} / ${count}`,
        fontSize: 8,
        color: "#667085",
        margin: [52, 18],
      }),
    })
    .getBuffer();
  const word = await Packer.toBuffer(new Document({ sections: [{ children }] }));
  return { pdf: Buffer.from(buffer), docx: word, zip: zipSync(files, { level: 0 }) };
}
