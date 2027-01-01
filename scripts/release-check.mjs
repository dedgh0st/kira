// Run against a production build with an isolated owner and synthetic reports only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { create, newFinding } from "../lib/model.ts";

const scratch = mkdtempSync(join(tmpdir(), "kira-release-"));
const output = process.argv.includes("--keep")
  ? mkdtempSync(join(tmpdir(), "kira-samples-"))
  : scratch;
process.env.KIRA_DATA = join(scratch, "workspace");
process.env.NODE_ENV = "production";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const { default: next } = await import("next");
const app = next({ dev: false, hostname: "127.0.0.1" });
const server = createServer(app.getRequestHandler());
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const command = (bin, args) =>
  execFileSync(bin, args, { encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
let cookie = "";
async function request(action, data) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api?action=${action}`, {
    method: data ? "POST" : "GET",
    headers: { cookie, "x-kira": "1" },
    redirect: "error",
    body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok)
    throw Error(
      `${action.split("&")[0]} failed (${response.status}): ${(await response.json()).error}`,
    );
  if (action === "setup") cookie = response.headers.get("set-cookie").split(";")[0];
  return response;
}
async function post(action, data) {
  return (await request(action, data)).json();
}
function longTable() {
  const cell = (text) => ({
    type: "tableCell",
    attrs: { colspan: 1, rowspan: 1 },
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
  return {
    type: "doc",
    content: [
      {
        type: "table",
        content: Array.from({ length: 100 }, (_, i) => ({
          type: "tableRow",
          content: [cell(`CTRL${i + 1}`), cell("Pemeriksaan akses berkala untuk pengguna.")],
        })),
      },
    ],
  };
}
async function picture(index, w, h) {
  // Distinct flat PNGs with a visible redaction and no original file metadata.
  const lines = Array.from(
    { length: Math.ceil(h / 120) },
    (_, i) =>
      '<rect x="65" y="' +
      (95 + i * 120) +
      '" width="' +
      w * (0.42 + (i % 3) * 0.13) +
      '" height="36" fill="#bdd6d3"/>',
  ).join("");
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '"><rect width="100%" height="100%" fill="#f2f8f7"/><rect width="100%" height="64" fill="#13554f"/>' +
    lines +
    '<rect x="' +
    (80 + index * 4) +
    '" y="205" width="280" height="52" fill="black"/></svg>';
  return sharp(Buffer.from(svg)).flatten().png().toBuffer();
}
async function pixelHash(input) {
  return digest(await sharp(input).removeAlpha().toColourspace("srgb").raw().toBuffer());
}
async function report(name, count, images) {
  const doc = create("Pentest", `Kira ${name}`, "Example Studio", "Kira QA");
  Object.assign(doc, {
    summary: "Ringkasan pengujian dan peninjauan akses.",
    scope: "Aplikasi contoh",
    period: "2026-01",
    font: "Liberation Sans",
  });
  doc.findings = Array.from({ length: count }, (_, i) => ({
    ...newFinding(),
    title: `Peninjauan akses ${i + 1}`,
    code: `QA${String(i + 1).padStart(3, "0")}`,
    severity: "High",
    asset: "example.test",
    description: i ? "Hak akses perlu ditinjau secara berkala. ".repeat(35) : longTable(),
    impact: "Riwayat perubahan tidak lengkap.",
    remediation: "Tetapkan penanggung jawab untuk setiap tinjauan.",
  }));
  if (count > 1) doc.findings[0].related = [doc.findings.at(-1).id];
  const { version } = await post("save", { doc, version: 0 });
  // A private, detached upload must never appear in any export.
  await post(`image&id=${doc.id}`, await picture(100, 960, 480));
  const hashes = [],
    pixels = [];
  let megapixels = 0;
  for (let i = 0; i < images; i++) {
    const [w, h] = i === 0 ? [1000, 16000] : [1600, 900];
    const bytes = await picture(i + count, w, h);
    const { id } = await post(`image&id=${doc.id}`, bytes);
    const saved = Buffer.from(await (await request(`image&id=${id}`)).arrayBuffer());
    hashes.push(digest(saved));
    pixels.push(await pixelHash(saved));
    megapixels += (w * h) / 1e6;
    doc.findings[Math.floor((i * count) / images)].pictures.push({
      id,
      reviewed: true,
      pixelated: false,
      caption: `Evidence${String(i + 1).padStart(3, "0")}`,
    });
  }
  const saved = await post("save", { doc, version });
  const started = performance.now();
  await post(`final&id=${doc.id}`, { version: saved.version, reviewed: true, format: "pdf" });
  const elapsed = Math.round(performance.now() - started);
  const artifacts = {};
  for (const format of ["pdf", "docx", "zip"]) {
    const data = await request(`download&id=${doc.id}&version=${saved.version}&format=${format}`);
    artifacts[format] = Buffer.from(await data.arrayBuffer());
    writeFileSync(join(output, `${name}.${format}`), artifacts[format]);
  }
  const { pdf, docx, zip } = artifacts;
  const word = unzipSync(docx),
    archive = unzipSync(zip);
  const media = Object.keys(word).filter((k) => k.startsWith("word/media/") && word[k].length);
  const expected = [...hashes].sort();
  assert.deepEqual(media.map((k) => digest(word[k])).sort(), expected, "DOCX evidence bytes");
  assert.deepEqual(
    Object.keys(archive)
      .filter((k) => k !== "report.md")
      .map((k) => digest(archive[k]))
      .sort(),
    expected,
    "ZIP evidence bytes",
  );
  const markdown = Buffer.from(archive["report.md"]).toString();
  const wordText = Buffer.from(word["word/document.xml"]).toString();
  const checks = doc.findings.flatMap((f) => [f.code, ...f.pictures.map((p) => p.caption)]);
  if (count) checks.push("CTRL100", "High");
  function check(text, label) {
    const flat = text.replace(/\s+/g, "");
    for (const token of checks) assert.ok(flat.includes(token), `${label} missing ${token}`);
    assert.doesNotMatch(text, /\/api\?action=image/);
  }
  check(markdown, "Markdown");
  check(wordText, "Word");
  let i = 0;
  for (const [a, f] of doc.findings.entries())
    for (const b of f.pictures.keys()) {
      const path = `evidence/${a + 1}-${b + 1}.png`;
      assert.ok(markdown.includes(path));
      assert.equal(digest(archive[path]), hashes[i++]);
    }
  const path = join(output, `${name}.pdf`);
  const extract = (file) => command("pdftotext", ["-layout", file, "-"]);
  const native = extract(path);
  check(native, "PDF");
  const mediaDir = join(scratch, `${name}-media`);
  mkdirSync(mediaDir);
  command("pdfimages", ["-png", path, join(mediaDir, "figure")]);
  const extracted = [];
  for (const file of readdirSync(mediaDir)) extracted.push(await pixelHash(join(mediaDir, file)));
  assert.deepEqual(extracted.sort(), pixels.sort(), "PDF evidence pixels");
  const desktop = join(output, "writer");
  mkdirSync(desktop, { recursive: true });
  command("soffice", [
    `-env:UserInstallation=${pathToFileURL(join(scratch, "profile")).href}`,
    "--headless",
    "--convert-to",
    "pdf",
    "--outdir",
    desktop,
    join(output, `${name}.docx`),
  ]);
  const writer = extract(join(desktop, `${name}.pdf`));
  check(writer, "Writer");
  function layout(file, text) {
    const positions = command("pdfimages", ["-list", file])
      .split("\n")
      .slice(2)
      .map((row) => row.trim().split(/\s+/))
      .filter((row) => row[2] === "image")
      .map((row) => Number(row[0]));
    const pages = text.split("\f").slice(0, -1);
    const labels = doc.findings.flatMap((f, k) => f.pictures.map((_, j) => `${k + 1}.${j + 1}`));
    const captions = [];
    pages.forEach((page, i) => {
      if (i)
        assert.ok(
          page.replace(/\s/g, "").endsWith(`${i + 1}/${pages.length}`),
          `Incorrect page number on page ${i + 1}`,
        );
      for (const match of page.matchAll(/Figure\s+(\d+\.\d+)\s+Evidence(\d+)/g)) {
        const number = Number(match[2]);
        assert.equal(number, captions.length + 1);
        assert.equal(labels[number - 1], match[1]);
        captions.push(i + 1);
      }
    });
    assert.equal(captions.length, images);
    assert.deepEqual(positions, captions, "Each caption must be on its image page");
  }
  layout(path, native);
  layout(join(desktop, `${name}.pdf`), writer);
  const pages = (text) => text.split("\f").length - 1;
  console.log(
    JSON.stringify({
      name,
      count,
      images,
      megapixels: +megapixels.toFixed(2),
      finalizeMs: elapsed,
      peakMiB: Math.ceil(process.resourceUsage().maxRSS / 1024),
      pdfPages: pages(native),
      writerPages: pages(writer),
      bytes: [pdf.length, docx.length, zip.length],
    }),
  );
  return { doc, artifacts };
}
try {
  await app.prepare();
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  await post("setup", { name: "QA", password: randomUUID() });
  console.log(command("soffice", ["--version"]).trim());
  await report("empty", 0, 0);
  const standard = await report("standard", 5, 10);
  await report("large", 50, 40);
  if (process.argv.includes("--upgrade")) {
    const { rehearse } = await import("./upgrade-check.mjs");
    await rehearse(standard.doc, standard.artifacts, scratch);
  }
  if (output !== scratch) console.log("Synthetic samples", output);
} catch (error) {
  // The Next.js process installs its own uncaught exception handler.
  process.exitCode = 1;
  console.error(error.message);
  console.error(
    error.stack
      ?.split("\n")
      .filter((line) => line.includes("scripts/"))
      .join("\n"),
  );
} finally {
  server.closeAllConnections();
  server.close();
  try {
    await app.close();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
