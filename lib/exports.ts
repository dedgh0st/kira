import pdf from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Content } from "pdfmake";
import {
  Bookmark,
  InternalHyperlink,
  ExternalHyperlink,
  Table,
  TableRow,
  TableCell,
  WidthType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { strToU8, zipSync } from "fflate";
import { blocks, type Body, type Run } from "./rich";
import {
  findingLabel,
  details,
  distribution,
  markdown,
  rating,
  sections,
  type Report,
} from "./model";
pdf.addVirtualFileSystem(fonts);
type Picture = { bytes: Uint8Array; w: number; h: number };
export async function render(d: Report, label: string, get: (id: string) => Picture) {
  const content: Content[] = [];
  const children: (Paragraph | Table)[] = [];
  const files: Record<string, Uint8Array> = { "report.md": strToU8(markdown(d)) };
  let cover = true;
  function page() {
    content.push({ text: "", pageBreak: "before" });
    children.push(new Paragraph({ pageBreakBefore: true }));
  }
  function line(s: string, size = 10, heading = false, id?: string) {
    const center = cover && d.cover === "Classic";
    const runs = s.split("\n").map(
      (text, i) =>
        new TextRun({
          text,
          color: (heading ? d.accent : "#17243C").slice(1),
          size: 2 * size,
          bold: heading,
          break: i ? 1 : 0,
        }),
    );
    const color = heading ? d.accent : "#17243C";
    content.push({
      text: s,
      id,
      alignment: center ? "center" : "left",
      fontSize: size,
      bold: heading,
      color,
      margin: [0, heading ? 12 : 3, 0, 4],
      lineHeight: 1.23,
    });
    children.push(
      new Paragraph({
        alignment: center ? "center" : "left",
        keepNext: heading,
        heading: heading
          ? size > 18
            ? HeadingLevel.HEADING_1
            : HeadingLevel.HEADING_2
          : undefined,
        spacing: { before: heading ? 160 : 50, after: 60 },
        children: id ? [new Bookmark({ id, children: runs })] : runs,
      }),
    );
  }
  function pdfRuns(parts: Run[], bold = false): Content[] {
    return parts.map((r) => ({
      text: r.text,
      bold: bold || r.bold,
      italics: r.italic,
      decoration: r.strike ? "lineThrough" : r.link ? "underline" : undefined,
      link: r.link,
      color: r.link ? d.accent : "#17243C",
      background: r.code ? "#EAF1F3" : undefined,
    }));
  }
  function wordRuns(parts: Run[], bold = false) {
    return parts
      .map((r) => {
        const runs = r.text.split("\n").map(
          (text, i) =>
            new TextRun({
              text,
              break: i ? 1 : 0,
              bold: bold || r.bold,
              italics: r.italic,
              strike: r.strike,
              font: r.code ? "Consolas" : undefined,
              style: r.link ? "Hyperlink" : undefined,
            }),
        );
        return r.link ? new ExternalHyperlink({ link: r.link, children: runs }) : runs;
      })
      .flat();
  }
  function body(value: Body) {
    for (const block of blocks(value)) {
      if (block.kind === "table") {
        content.push({
          layout: "lightHorizontalLines",
          fontSize: 9,
          margin: [0, 6, 0, 8],
          table: {
            headerRows: block.header ? 1 : 0,
            widths: block.cells[0].map(() => "*"),
            body: block.cells.map((row, i) =>
              row.map((cell) => ({
                text: pdfRuns(cell, block.header && !i),
                fillColor: block.header && !i ? "#EAF1F3" : undefined,
              })),
            ),
          },
        });
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: block.cells.map(
              (row, i) =>
                new TableRow({
                  tableHeader: block.header && !i,
                  children: row.map(
                    (cell) =>
                      new TableCell({
                        shading: block.header && !i ? { fill: "EAF1F3" } : undefined,
                        children: [new Paragraph({ children: wordRuns(cell, block.header && !i) })],
                      }),
                  ),
                }),
            ),
          }),
        );
        continue;
      }
      const heading = block.kind === "heading",
        code = block.kind === "codeBlock";
      const parts = [
        ...(block.prefix ? [{ text: block.prefix + " " }] : []),
        ...block.parts.map((r) => ({ ...r, code: r.code || code })),
      ];
      content.push({
        text: pdfRuns(parts, heading),
        fontSize: heading ? 12 : 10,
        margin: [12 * block.depth, 3, 0, 4],
        lineHeight: 1.22,
      });
      children.push(
        new Paragraph({
          indent: { left: 240 * block.depth },
          spacing: { after: 90 },
          children: wordRuns(parts, heading),
        }),
      );
    }
  }
  if (d.cover === "Signature") {
    content.push({
      canvas: [{ type: "rect", x: 0, y: 0, w: 490, h: 10, color: d.accent }],
      margin: [0, 0, 0, 90],
    });
    children.push(
      new Paragraph({ shading: { fill: d.accent.slice(1) }, spacing: { after: 1800 } }),
    );
  }
  if (d.cover === "Classic") {
    content.push({ text: " ", margin: [0, 140, 0, 0] });
    children.push(new Paragraph({ spacing: { after: 2800 } }));
  }
  if (d.logo) {
    const { bytes, w, h } = get(d.logo),
      scale = Math.min(160 / w, 64 / h, 1);
    const alignment = d.cover === "Classic" ? "center" : "left";
    content.push({
      image: "data:image/png;base64," + Buffer.from(bytes).toString("base64"),
      fit: [120, 48],
      alignment,
    });
    children.push(
      new Paragraph({
        alignment,
        children: [
          new ImageRun({
            type: "png",
            data: bytes,
            transformation: { width: w * scale, height: h * scale },
          }),
        ],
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
  line(d.title || "Untitled report", d.cover === "Compact" ? 25 : 34, true);
  line(
    [d.client, d.author, new Date().toISOString().slice(0, 10)].filter(Boolean).join("   ·   "),
    12,
  );
  cover = false;
  if (d.cover !== "Compact") page();
  const before = sections(d, "before"),
    after = sections(d, "after");
  if (d.contents) {
    line("Contents", 18, true);
    const titles = [...before.map((x) => x[0]), findingLabel(d), ...after.map((x) => x[0])];
    titles.forEach((name, i) => {
      const anchor = "section" + i;
      const text = i + 1 + ".   " + name;
      content.push({
        columns: [
          { text, linkToDestination: anchor },
          { pageReference: anchor, width: 40, alignment: "right" },
        ],
        fontSize: 10,
        margin: [0, 5],
      });
      children.push(
        new Paragraph({
          children: [
            new InternalHyperlink({
              anchor,
              children: [new TextRun({ text, style: "Hyperlink" })],
            }),
          ],
        }),
      );
    });
    page();
  }
  let index = 0;
  function section(title: string) {
    line(title, 16, true, "section" + index++);
  }
  for (const [k, v] of before) {
    section(k);
    body(v);
  }
  section(findingLabel(d) + " · " + d.findings.length);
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
      body(v);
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
  for (const [k, v] of after) {
    section(k);
    body(v);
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
