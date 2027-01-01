import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Encrypter, Decrypter } from "age-encryption";
import { unzipSync } from "fflate";
import sharp from "sharp";

// Exercise the last schema 3 store and CLI from the pinned local history.
// Only the scratch databases created here are opened. No network or live volume.
const previous = "8f0b17dc0a33e8e61738afafd209574b9c524595";
export async function rehearse(doc, files, root) {
  const before = process.env.KIRA_DATA;
  const password = randomUUID();
  const original = join(root, "original"),
    upgraded = join(root, "upgrade"),
    rollback = join(root, "rollback");
  const code = mkdtempSync(resolve("scripts", ".kira-rehearsal-"));
  const storage = (dir, mode, input, legacy = false) =>
    execFileSync(
      process.execPath,
      [resolve(legacy ? join(code, legacy) : ".", "scripts/storage.mjs"), mode],
      {
        env: { ...process.env, KIRA_DATA: dir },
        input,
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
  const stores = [];
  async function open(dir, legacy) {
    process.env.KIRA_DATA = dir;
    const folder = legacy ? join(code, legacy) : ".";
    if (legacy) {
      const source = execFileSync(
        "git",
        ["archive", `--prefix=${legacy}/`, previous, "lib", "scripts/storage.mjs"],
        { maxBuffer: 8 * 1024 * 1024 },
      );
      execFileSync("tar", ["-x", "-C", code], { input: source });
    }
    const store = await import(pathToFileURL(resolve(folder, "lib/store.ts")).href);
    const sql = store.db();
    stores.push(sql);
    assert.equal(sql.prepare("PRAGMA user_version").get().user_version, legacy ? 3 : 4);
    assert.equal(sql.prepare("SELECT COUNT(*) n FROM sessions").get().n, 0);
    assert.ok(store.login("QA", password, dir === original));
    return store;
  }
  function check(store) {
    const record = store.records()[0];
    assert.equal(record.doc.title, doc.title);
    assert.equal(record.doc.findings.length, doc.findings.length);
    assert.equal(record.doc.findings.flatMap((f) => f.pictures).length, 10);
    assert.deepEqual(record.finals, [2]);
    const row = store
      .db()
      .prepare("SELECT pdf,docx,zip FROM snapshots WHERE report=? AND version=2")
      .get(doc.id);
    for (const k of ["pdf", "docx", "zip"]) assert.ok(files[k].equals(row[k]));
    assert.equal(store.db().prepare("SELECT COUNT(*) n FROM pictures").get().n, 10);
  }
  try {
    const old = await open(original, "v3");
    const draft = structuredClone(doc);
    draft.findings.forEach((f) => {
      f.pictures = [];
    });
    assert.ok(old.save(draft, 0, false));
    const archive = unzipSync(files.zip);
    for (const [i, f] of draft.findings.entries()) {
      for (const [j, p] of doc.findings[i].pictures.entries()) {
        const bytes = archive[`evidence/${i + 1}-${j + 1}.png`];
        const { width, height } = await sharp(bytes).metadata();
        f.pictures.push({ ...p, ...old.storePicture(doc.id, bytes, width, height) });
      }
    }
    assert.ok(old.save(draft, 1, false));
    old
      .db()
      .prepare("INSERT INTO snapshots VALUES(?,2,?,?,?,?)")
      .run(doc.id, JSON.stringify(draft), files.pdf, files.docx, files.zip);
    check(old);
    const key = randomUUID();
    const enc = new Encrypter();
    enc.setPassphrase(key);
    const backup = await enc.encrypt(storage(original, "backup", undefined, "v3"));
    async function decrypt() {
      const dec = new Decrypter();
      dec.addPassphrase(key);
      return dec.decrypt(backup);
    }
    const prior = JSON.parse(storage(upgraded, "verify", await decrypt()));
    assert.equal(prior.version, 3);
    storage(upgraded, "restore", await decrypt());
    const current = await open(upgraded);
    check(current);
    assert.equal(current.db().prepare("SELECT COUNT(*) n FROM picture_timers").get().n, 10);
    assert.ok(current.save({ ...current.records()[0].doc, title: "After upgrade" }, 2, false));
    const copy = storage(upgraded, "backup");
    const after = JSON.parse(storage(upgraded, "verify", copy));
    assert.deepEqual(after, { ...prior, version: 4 });
    assert.throws(
      () => storage(join(root, "refused"), "restore", copy, "v3"),
      (e) => String(e.stderr).includes("Invalid or uninitialized"),
    );
    storage(rollback, "restore", await decrypt(), "v3");
    const restored = await open(rollback, "rollback");
    check(restored);
    assert.deepEqual(restored.records(), old.records());
    assert.equal(current.records()[0].doc.title, "After upgrade");
    check(old);
    console.log(
      "Schema 3 → 4 → restored 3. Sign-in, session invalidation, 10 images and all final artifacts verified.",
    );
  } finally {
    for (const db of stores) db.close();
    process.env.KIRA_DATA = before;
    rmSync(code, { recursive: true, force: true });
  }
}
