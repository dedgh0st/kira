import { monitoringConfig, sample } from "@/lib/monitoring";
import { cloudEnabled, cloudRequest } from "@/lib/cloud";
import { materialize, readFile, type Remote } from "@/lib/cloud-store";
import { libraryLimit } from "@/lib/finding-library";
import { mutation, fileLimit } from "@/lib/report-templates";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { entrySchema, preferences } from "@/lib/workspace";
import {
  changePassword,
  verifyPassword,
  workspace,
  editEntry,
  editReportTemplate,
  saveLibraryTemplate,
  findingLibrary,
  importLibrary,
  updatePreferences,
  db,
  digest,
  login,
  owner,
  records,
  revisions,
  save,
  storePicture,
} from "@/lib/store";
import { schema, check } from "@/lib/model";
import { encryptedBackup } from "@/lib/backup";
import { maintenanceInfo, retentionDays, setRetention, runIfDue, cleanup } from "@/lib/maintenance";
import { render } from "@/lib/exports";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const json = (value: unknown) => NextResponse.json(value, { headers });
const getToken = (r: NextRequest) => digest(r.cookies.get("kira")?.value || "");
function authorized(r: NextRequest) {
  return !!db()
    .prepare("SELECT 1 FROM sessions WHERE hash=? AND expires>?")
    .get(getToken(r), Date.now());
}
const types = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  zip: "application/zip",
};
function file(data: Uint8Array, format: keyof typeof types, label: string) {
  return new Response(new Uint8Array(data), {
    headers: {
      ...headers,
      "Content-Type": types[format],
      "Content-Disposition": `attachment; filename="Kira-${label}.${format}"`,
    },
  });
}
export const maxDuration = 120;
export async function GET(r: NextRequest) {
  return cloudEnabled() ? cloudRequest(r, get) : get(r);
}
async function get(r: NextRequest, remote?: Remote) {
  const q = r.nextUrl.searchParams;
  const action = q.get("action");
  const signed = authorized(r);
  if (signed && !action) {
    try {
      runIfDue();
    } catch {
      // A failed sweep must leave the workspace accessible for recovery.
      console.warn("Kira could not check unused images. Review storage in Settings.");
    }
  }
  if (!action)
    return json(
      signed
        ? { cloud: !!remote, setup: false, ...workspace(), records: records() }
        : { setup: !owner() },
    );
  if (!signed) return fail("Sign in required", 401);
  const id = q.get("id") || "";
  const version = Number(q.get("version"));
  if (action === "image") {
    const picture = db().prepare("SELECT bytes FROM pictures WHERE id=?").get(id);
    if (picture)
      return new Response(
        new Uint8Array(
          remote ? await readFile(remote, String(picture.bytes)) : (picture.bytes as Uint8Array),
        ),
        {
          headers: { ...headers, "Content-Type": "image/png" },
        },
      );
  }
  if (action === "snapshot") {
    if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(version) || version < 1)
      return fail("Choose a report and a final version.");
    const row = db()
      .prepare("SELECT doc FROM snapshots WHERE report=? AND version=?")
      .get(id, version);
    if (!row) return fail("Final version unavailable for this report.", 404);
    try {
      const doc = schema.parse(JSON.parse(String(row.doc)));
      if (doc.id !== id) return fail("Invalid version.", 409);
      return json(doc);
    } catch {
      return fail("Unable to read this final version.", 409);
    }
  }
  if (action === "download") {
    const parsed = z.enum(["pdf", "docx", "zip"]).safeParse(q.get("format"));
    if (!parsed.success) return fail("Unknown format");
    const format = parsed.data;
    const row = db()
      .prepare(`SELECT ${format} AS bytes FROM snapshots WHERE report=? AND version=?`)
      .get(id, version);
    if (row)
      return file(
        remote ? await readFile(remote, String(row.bytes)) : (row.bytes as Uint8Array),
        format,
        "v" + version,
      );
  }
  return fail("Not found", 404);
}
async function limited(r: NextRequest, max: number) {
  const reader = r.body?.getReader();
  if (!reader) throw new Error("Body required");
  const parts: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) {
      await reader.cancel();
      throw new Error("Size limit");
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
export async function POST(r: NextRequest) {
  return cloudEnabled() ? cloudRequest(r, post) : post(r);
}
async function post(r: NextRequest, remote?: Remote) {
  const q = r.nextUrl.searchParams;
  const action = q.get("action");
  if (r.headers.get("x-kira") !== "1" || r.headers.get("sec-fetch-site") === "cross-site")
    return fail("Origin rejected", 403);
  try {
    if (action === "login" || action === "setup") {
      const input = z
        .object({ name: z.string().trim().max(100), password: z.string().min(12).max(256) })
        .parse(JSON.parse((await limited(r, 4096)).toString()));
      if (action === "setup" && !input.name) return fail("Enter your name");
      const token = login(input.name, input.password, action === "setup");
      if (!token) return fail("Unable to sign in. Check your password or retry in a minute.", 403);
      const res = json({ ok: true });
      res.cookies.set("kira", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: r.nextUrl.protocol === "https:" || r.headers.get("x-forwarded-proto") === "https",
        path: "/",
        maxAge: 43200,
      });
      return res;
    }
    if (!authorized(r))
      return fail("Session expired. Sign in again in another tab, then retry.", 401);
    if (action === "monitoring") {
      const config = monitoringConfig();
      return json({ ...config, probe: config.enabled ? await sample() : undefined });
    }
    if (action === "maintenance") return json(maintenanceInfo(getToken(r)));
    if (action === "revoke") {
      db().prepare("DELETE FROM sessions WHERE hash<>?").run(getToken(r));
      return json({ ok: true });
    }
    if (["password", "backup", "retention", "cleanup"].includes(action ?? "")) {
      const input = JSON.parse((await limited(r, 4096)).toString());
      if (!authorized(r)) return fail("Sign in again to continue.", 401);
      const secret = z.string().min(12).max(256);
      const current = secret.parse(input.password);
      const denied = () => fail("Check your current password or retry in a minute.", 403);
      if (action === "password") {
        const next = secret.parse(input.next);
        if (current === next || !next.trim()) return fail("Choose a different password.");
        if (!changePassword(current, next)) return denied();
        const res = json({ ok: true });
        res.cookies.delete("kira");
        return res;
      }
      if (!verifyPassword(current)) return denied();
      if (action === "backup") {
        const passphrase = secret.parse(input.passphrase);
        if (current === passphrase || passphrase.trim().length < 12)
          return fail("Use a separate backup passphrase of at least 12 characters.");
        if (remote) await materialize(db(), remote);
        const body = await encryptedBackup(passphrase, remote ? db() : undefined);
        if (!body) return fail("A backup is already running. Retry shortly.", 409);
        const name =
          "Kira-" + new Date().toISOString().slice(0, 19).replaceAll(":", "-") + ".sqlite.age";
        return new Response(body, {
          headers: {
            ...headers,
            "Content-Type": "application/octet-stream",
            "Content-Disposition": 'attachment; filename="' + name + '"',
          },
        });
      }
      if (action === "retention") setRetention(retentionDays.parse(input.days));
      else if (
        !cleanup(
          z
            .string()
            .regex(/^[a-f0-9]{64}$/)
            .parse(input.preview),
        )
      )
        return fail("Unused images changed. Refresh storage and review the new count.", 409);
      return json({ ok: true });
    }
    if (action === "logout") {
      db().prepare("DELETE FROM sessions WHERE hash=?").run(getToken(r));
      const res = json({ ok: true });
      res.cookies.delete("kira");
      return res;
    }
    const id = q.get("id") || "";
    if (action === "image") {
      if (!db().prepare("SELECT 1 FROM reports WHERE id=?").get(id))
        return fail("Save the report first");
      const raw = await limited(r, 32 * 1024 * 1024);
      const img = sharp(raw, { limitInputPixels: 16000000 });
      const info = await img.metadata();
      if (info.format !== "png" || (info.pages || 1) > 1) return fail("Expected a flat PNG");
      const { data, info: out } = await img
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer({ resolveWithObject: true });
      return json(storePicture(id, data, out.width, out.height));
    }
    if (action === "report-template") {
      const input = mutation.parse(JSON.parse((await limited(r, fileLimit)).toString()));
      const error = editReportTemplate(input);
      return error ? fail(error, 409) : json({ ok: true });
    }
    if (action === "import-library") {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await limited(r, libraryLimit));
      return json(importLibrary(text));
    }
    const input = JSON.parse((await limited(r, 4 * 1024 * 1024)).toString());
    if (action === "directory" || action === "remove-entry") {
      const error = editEntry(entrySchema.parse(input), action === "remove-entry");
      return error ? fail(error, 409) : json({ ok: true });
    }
    if (action === "preferences") {
      updatePreferences(preferences.parse(input));
      return json({ ok: true });
    }
    if (action === "library" || action === "template" || action === "remove-template") {
      if (action === "template" && !saveLibraryTemplate(input))
        return fail("A template with this title already exists in this category.", 409);
      if (action === "remove-template")
        db().prepare("DELETE FROM templates WHERE id=?").run(z.uuid().parse(input.id));
      return json(findingLibrary());
    }
    const version = z.int().nonnegative().parse(input.version);
    if (action === "save") {
      const doc = schema.parse(input.doc);
      if (!save(doc, version, input.archived === true))
        return fail(
          "A newer draft exists or an image or workspace item is missing. Copy your edits before reloading.",
          409,
        );
      return json({ version: version + 1 });
    }
    if (action === "export" || action === "final") {
      const row = db().prepare("SELECT doc FROM reports WHERE id=? AND version=?").get(id, version);
      if (!row) return fail("Draft changed. Reload before exporting.", 409);
      const doc = schema.parse(JSON.parse(String(row.doc)));
      const final = action === "final";
      if (final && (check(doc).errors.length || input.reviewed !== true))
        return fail("Complete the review first");
      const format = z.enum(["pdf", "docx", "zip"]).parse(input.format);
      const issuedOn = new Date().toISOString().slice(0, 10);
      const reset = remote ? await materialize(db(), remote, id) : undefined;
      const result = await render(
        doc,
        final ? "v" + version : "DRAFT",
        (key) =>
          db().prepare("SELECT bytes,w,h FROM pictures WHERE id=? AND report=?").get(key, id) as {
            bytes: Uint8Array;
            w: number;
            h: number;
          },
        revisions(id),
        issuedOn,
      ).finally(() => reset?.());
      if (!final) return file(result[format], format, "draft");
      const inserted = db()
        .prepare(
          "INSERT OR IGNORE INTO snapshots SELECT id,version,?,?,?,? FROM reports WHERE id=? AND version=?",
        )
        .run(
          JSON.stringify({ ...doc, issuedOn, revisionNote: doc.control ? doc.revisionNote : "" }),
          result.pdf,
          result.docx,
          result.zip,
          id,
          version,
        );
      if (!inserted.changes)
        return fail("Version changed or already finalized. Reload to see saved versions.", 409);
      return json({
        version,
        revision: {
          version,
          date: issuedOn,
          author: doc.author,
          note: doc.control ? doc.revisionNote : "",
        },
      });
    }
    return fail("Unknown action");
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Check required fields and size limits.");
    return fail("Could not process this request. Check the file or storage limits and retry.");
  }
}
