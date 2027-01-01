import { geometry } from "./page-design";
import type { Content } from "pdfmake";
import { ChartRun } from "docx/charts";
import { TextWatermark } from "docx/watermarks";
import {
  Header,
  Footer,
  PageNumber,
  Paragraph,
  TextRun,
  Table,
  TableCell,
  TableRow,
  WidthType,
  BorderStyle,
  type ISectionOptions,
} from "docx";
import type { Report } from "./model";
import { background, chrome, statistics } from "./reporting";

const navy = "#10243A";
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const borders = {
  top: noBorder,
  left: noBorder,
  right: noBorder,
  bottom: noBorder,
  insideHorizontal: noBorder,
  insideVertical: noBorder,
};
export function wordPage(d: Report, label: string): Omit<ISectionOptions, "children"> {
  const g = geometry(d);
  const { header, footer } = chrome(d, label);
  const color = "526273";
  const mark = d.watermark
    ? [
        new TextWatermark({
          text: d.watermark,
          color: "ADBCC6",
          opacity: 0.24,
          bold: true,
          width: 410,
        }),
      ]
    : [];
  return {
    properties: {
      titlePage: d.cover !== "Compact",
      page: {
        size: { width: 11906, height: 16838 },
        margin: d.margins
          ? {
              top: g.top * 20,
              bottom: g.bottom * 20,
              left: g.left * 20,
              right: g.right * 20,
              header: 340,
              footer: 340,
            }
          : { top: 1150, bottom: 1150, left: 1060, right: 1060, header: 540, footer: 540 },
      },
    },
    headers: {
      default: new Header({
        children: [
          new Paragraph({ children: [new TextRun({ text: header, size: 16, color }), ...mark] }),
        ],
      }),
    },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: "right",
            children: [
              new TextRun({ text: footer, size: 16, color }),
              ...(d.pageNumbers
                ? [
                    new TextRun({
                      children: ["       ", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES],
                      size: 16,
                      color,
                    }),
                  ]
                : []),
            ],
          }),
        ],
      }),
    },
  };
}
export function coverBackground(d: Report): Content {
  const g = geometry(d);
  const dark = d.theme === "Midnight";
  const minimal = d.theme === "Minimal";
  const ink = dark ? "#72D5D4" : d.accent;
  return {
    canvas: [
      {
        type: "rect",
        x: 0,
        y: 0,
        w: 595.27,
        h: 841.88,
        color: dark ? navy : minimal ? "#FFFFFF" : "#F2F7F7",
      },
      { type: "rect", x: g.left, y: g.top - 12, w: g.width, h: minimal ? 1 : 5, color: ink },
      ...(minimal
        ? []
        : Array.from({ length: 16 }, (_, index) => ({
            type: "polyline" as const,
            points: [
              { x: 146 + index * 12, y: 841 },
              { x: 411, y: 596 + index * 12 },
              { x: 595, y: 660 + index * 12 },
            ],
            lineWidth: 0.7,
            lineColor: dark ? "#277080" : "#AACBCB",
          }))),
      { type: "rect", x: g.left, y: 842 - g.bottom - 13, w: 72, h: 2, color: ink },
    ],
  };
}
export function coverPanel(d: Report, lines: Paragraph[]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    rows: [
      new TableRow({
        height: { value: Math.min(12500, (geometry(d).height - 42) * 20), rule: "atLeast" },
        children: [
          new TableCell({
            shading: {
              fill:
                d.theme === "Midnight"
                  ? navy.slice(1)
                  : d.theme === "Minimal"
                    ? "FFFFFF"
                    : "F2F7F7",
            },
            borders: {
              top: {
                style: BorderStyle.SINGLE,
                size: d.theme === "Minimal" ? 6 : 30,
                color: d.accent.slice(1),
              },
            },
            margins: { top: 1050, bottom: 1100, left: 550, right: 550 },
            children: lines,
          }),
        ],
      }),
    ],
  });
}
export function reportGrid(d: Report, rows: string[][], widths: number[], heat = false) {
  const pdf: Content = {
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => "#CFDADC",
      vLineColor: () => "#CFDADC",
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    margin: [0, 6, 0, 9],
    fontSize: 9,
    color: "#203244",
    table: {
      headerRows: 1,
      widths: widths.map((x) => x + "%"),
      body: rows.map((row, i) =>
        row.map((text, j) => ({
          text,
          bold: i === 0 || j === 0,
          alignment: heat && j ? "center" : "left",
          fillColor: background(d, i, j, heat),
        })),
      ),
    },
  };
  const border = { style: BorderStyle.SINGLE, size: 4, color: "CFDADC" };
  const word = new Table({
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border,
    },
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: widths.map((w) => Math.round(geometry(d).width * 0.2 * w)),
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    rows: rows.map(
      (row, i) =>
        new TableRow({
          tableHeader: i === 0,
          children: row.map(
            (text, j) =>
              new TableCell({
                width: { size: widths[j], type: WidthType.PERCENTAGE },
                shading: { fill: background(d, i, j, heat).slice(1) },
                children: [
                  new Paragraph({
                    alignment: heat && j ? "center" : "left",
                    children: [
                      new TextRun({ text, bold: i === 0 || j === 0, size: 18, color: "203244" }),
                    ],
                  }),
                ],
              }),
          ),
        }),
    ),
  });
  return { pdf, word };
}
export function chart(d: Report) {
  const width = geometry(d).width - 110;
  const { counts } = statistics(d);
  const colors = counts.map((x) => (d.theme === "Minimal" ? "#46505C" : x.color));
  const pdf: Content = {
    margin: [0, 5, 0, 6],
    unbreakable: true,
    stack: counts.map(({ count, level }, i) => ({
      margin: [0, 3, 0, 3],
      fontSize: 9,
      columns: [
        { text: level, width: 70 },
        {
          width: width + 2,
          margin: [0, 2, 0, 0],
          canvas: [
            { type: "rect", x: 0, y: 0, w: width, h: 7, color: "#EFF3F4" },
            {
              type: "rect",
              x: 0,
              y: 0,
              w: (width * count) / (d.findings.length || 1),
              h: 7,
              color: colors[i],
            },
          ],
        },
        { text: String(count), bold: true, alignment: "right", width: 34 },
      ],
    })),
  };
  const word = new Paragraph({
    children: [
      new ChartRun({
        type: "bar",
        legend: false,
        transformation: {
          width: Math.min(580, geometry(d).width * 1.28),
          height: counts.length * 32 + 48,
        },
        categories: counts.map((x) => x.level).reverse(),
        dataLabels: { value: true },
        series: [
          {
            name: "Findings",
            values: counts.map((x) => x.count).reverse(),
            colors: colors.map((c) => c.slice(1)).reverse(),
          },
        ],
      }),
    ],
  });
  return { pdf, word };
}
