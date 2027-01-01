import { readFileSync } from "node:fs";
import path from "node:path";
import { geometry, type typefaces } from "./page-design";
import { resolveReport, relatedLabels } from "./model";
import pdf from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Content } from "pdfmake";
import {
  Bookmark,
  PageReference,
  TabStopType,
  LeaderType,
  Tab,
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
  reference,
  rating,
  type Revision,
  sections,
  type Report,
} from "./model";
import { controls, chrome, statistics, summaryTable } from "./reporting";
import { coverPanel, coverBackground, wordPage, reportGrid, chart } from "./presentation";
pdf.addVirtualFileSystem(fonts);
const registered = new Set<string>();
function registerFont(font: (typeof typefaces)[number]) {
  if (font === "Default" || registered.has(font)) return;
  const family = font.replace(" ", "");
  function face(style: string) {
    const name = family + "-" + style + ".ttf";
    const file = path.join(/* turbopackIgnore: true */ process.cwd(), "public", "fonts", name);
    pdf.addVirtualFileSystem({ [name]: readFileSync(file).toString("base64") });
    return name;
  }
  pdf.addFonts({
    [font]: {
      normal: face("Regular"),
      bold: face("Bold"),
      italics: face("Italic"),
      bolditalics: face("BoldItalic"),
    },
  });
  registered.add(font);
}
type Picture = { bytes: Uint8Array; w: number; h: number };
export async function render(
  source: Report,
  label: string,
  get: (id: string) => Picture,
  history: Revision[] = [],
  date = new Date().toISOString().slice(0, 10),
) {
  const d = resolveReport(source, date);
  const g = geometry(d);
  const font = d.font ?? "Default";
  registerFont(font);
  const wordFont = font === "Default" ? "Arial" : font;
  const bodySize = d.bodySize ?? 10;
  const content: Content[] = [];
  const children: (Paragraph | Table)[] = [];
  const files: Record<string, Uint8Array> = { "report.md": strToU8(markdown(source, date)) };
  let cover = true;
  const separate = d.cover !== "Compact",
    dark = separate && d.theme === "Midnight";
  const { header, footer } = chrome(d, label);
  function add(pair: { pdf: Content; word: Paragraph | Table }) {
    content.push(pair.pdf);
    children.push(pair.word);
  }
  function analytics() {
    const { matrix, note } = statistics(d);
    line("Severity distribution", 12, true);
    add(chart(d));
    line("Risk assessment matrix", 12, true);
    add(reportGrid(d, matrix, [37, 21, 21, 21], true));
    line(note, 9);
  }

  function page() {
    content.push({ text: "", pageBreak: "before" });
    children.push(new Paragraph({ pageBreakBefore: true }));
  }
  function line(s: string, size = bodySize, heading = false, id?: string) {
    const center = cover && d.cover === "Classic";
    const color =
      cover && dark
        ? heading && size < 20
          ? "#8CE7DA"
          : "#FFFFFF"
        : heading
          ? d.accent
          : "#17243C";
    const runs = s.split("\n").map(
      (text, i) =>
        new TextRun({
          text,
          font: wordFont,
          color: color.slice(1),
          size: 2 * size,
          bold: heading,
          break: i ? 1 : 0,
        }),
    );

    content.push({
      text: s,
      id,
      alignment: center ? "center" : "left",
      fontSize: size,
      bold: heading,
      color,
      margin: [0, cover && separate && size > 20 ? 92 : heading ? 12 : 3, 0, 4],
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
        spacing: { before: cover && separate && size > 20 ? 1950 : heading ? 160 : 50, after: 60 },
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
              font: r.code ? "Consolas" : wordFont,
              size: 2 * (bodySize + (bold ? 2 : 0)),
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
        fontSize: heading ? bodySize + 2 : bodySize,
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
  if (separate) content.push({ text: " ", margin: [0, 26, 0, 0] });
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
  line([d.brand, d.classification.toUpperCase()].filter(Boolean).join("    /    "), 11, true);
  const title = d.coverTitle || d.title || "Untitled report";
  line(title, separate ? (title.length > 70 ? 24 : 34) : 23, true);
  if (d.subtitle) line(d.subtitle, 13);
  line([d.client, d.author].filter(Boolean).join("   ·   "), 13);
  line(
    [d.documentId, d.mode.toUpperCase(), label, date].filter(Boolean).join("    /    "),
    10,
    true,
  );
  cover = false;
  if (separate) {
    const lines = children.splice(0) as Paragraph[];
    children.push(coverPanel(d, lines));
    page();
  }
  if (d.confidentiality?.trim()) {
    line("Confidentiality notice", 14, true);
    line(d.confidentiality);
  }
  if (d.control) {
    const { info, revisions } = controls(d, label, history, date);
    line("Document control", 17, true);
    add(reportGrid(d, info, [30, 70]));
    line("Revision history", 13, true);
    add(reportGrid(d, revisions, [15, 20, 23, 42]));
  }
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
          tabStops: [
            { type: TabStopType.RIGHT, position: g.width * 20 - 60, leader: LeaderType.DOT },
          ],
          children: [
            new InternalHyperlink({
              anchor,
              children: [new TextRun({ text, style: "Hyperlink" })],
            }),
            new TextRun({ children: [new Tab()] }),
            new PageReference(anchor, { hyperlink: true }),
          ],
        }),
      );
    });
    page();
  }
  let index = 0;
  function section(title: string, key: string) {
    const alreadyFresh =
      index === 0 && (d.contents || d.control || (separate && !d.confidentiality?.trim()));
    if (!alreadyFresh && d.layout?.find((s) => s.key === key)?.pageBreak) page();
    line(title, 16, true, "section" + index++);
  }
  if (d.control && !d.contents) page();
  const hasSummary = [...before, ...after].some(([, , key]) => key === "summary");
  function reportSection([k, v, key]: [string, Body, string]) {
    section(k, key);
    body(v);
    if (key === "summary" && d.analytics) analytics();
  }
  before.forEach(reportSection);
  section(findingLabel(d) + " · " + d.findings.length, "findings");
  if (d.analytics) {
    if (!hasSummary) analytics();
    line("Finding summary", 12, true);
    add(reportGrid(d, summaryTable(d), [20, 40, 20, 20]));
  } else if (d.findings.length) {
    line(distribution(d), 11, true);
    for (const [i, f] of d.findings.entries())
      line(reference(f, i) + "   " + rating(f) + "   /   " + (f.title || "Untitled"));
  }
  for (const [i, f] of d.findings.entries()) {
    content.push({ text: "", pageBreak: "before" });
    children.push(new Paragraph({ pageBreakBefore: true }));
    line(reference(f, i) + "   /   " + f.title, 20, true, "finding" + i);
    for (const target of relatedLabels(d, f)) {
      const anchor = "finding" + target.index,
        text = "Related finding · " + target.label;
      content.push({
        text,
        linkToDestination: anchor,
        color: d.accent,
        decoration: "underline",
        fontSize: 10,
        margin: [0, 4],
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
    }
    for (const [k, v] of details(f)) {
      line(k, 11, true);
      body(v);
    }
    for (const [j, p] of f.pictures.entries()) {
      const { bytes, w, h } = get(p.id);
      const scale = Math.min(520 / w, 690 / h, (g.width * 1.28) / w, 1);
      files[`evidence/${i + 1}-${j + 1}.png`] = bytes;
      content.push({
        image: "data:image/png;base64," + Buffer.from(bytes).toString("base64"),
        fit: [Math.min(475, g.width), Math.min(590, g.height - 70)],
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
  after.forEach(reportSection);
  const buffer = await pdf
    .createPdf({
      pageSize: "A4",
      pageMargins: [g.left, g.top, g.right, g.bottom],
      defaultStyle: { font: font === "Default" ? "Roboto" : font, fontSize: bodySize },
      content,
      background: (page) => (separate && page === 1 ? coverBackground(d) : []),
      watermark: d.watermark
        ? {
            text: d.watermark,
            opacity: 0.095,
            color: "#627D96",
            bold: true,
            angle: -32,
            fontSize: Math.min(64, 760 / d.watermark.length),
          }
        : undefined,
      header: (page) =>
        separate && page === 1
          ? []
          : {
              text: header,
              fontSize: 8,
              color: "#526273",
              margin: [g.left, Math.round(g.top * 0.33), g.right, 0],
            },
      footer: (page, count) =>
        separate && page === 1
          ? []
          : {
              columns: [
                { text: footer },
                { text: d.pageNumbers ? page + " / " + count : "", width: 65, alignment: "right" },
              ],
              fontSize: 8,
              color: "#526273",
              margin: [g.left, Math.round(g.bottom * 0.25), g.right, 0],
            },
    })
    .getBuffer();
  const word = await Packer.toBuffer(
    new Document({
      features: { updateFields: d.contents },
      styles: {
        default: { document: { run: { font: wordFont, size: 2 * bodySize, color: "17243C" } } },
      },
      sections: [{ ...wordPage(d, label), children }],
    }),
  );
  return { pdf: Buffer.from(buffer), docx: word, zip: zipSync(files, { level: 0 }) };
}
