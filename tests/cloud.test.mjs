import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { create, newFinding } from "../lib/model.ts";
import { db, login, requestDatabase, save, storePicture, verifyPassword } from "../lib/store.ts";
import { maintenanceInfo } from "../lib/maintenance.ts";
import {
  loadWorkspace,
  materialize,
  persist,
  storedPictures,
  objectPath,
} from "../lib/cloud-store.ts";

function simulate() {
  const files = new Map();
  let data = { revision: 0, payload: {} };
  async function remote(path, options = {}) {
    if (path.startsWith("/rest/")) {
      if (options.method !== "PATCH") return Response.json([data]);
      if (!path.includes("revision=eq." + data.revision)) return Response.json([]);
      data = JSON.parse(options.body);
      return Response.json([{ revision: data.revision }]);
    }
    if (options.method === "DELETE") {
      for (const key of JSON.parse(options.body).prefixes) files.delete(objectPath + key);
      return Response.json({});
    }
    if (options.method === "POST") {
      assert.equal(files.has(path), false);
      files.set(path, options.body);
      return Response.json({});
    }
    assert.ok(files.has(path));
    return new Response(files.get(path));
  }
  return { remote, files };
}

test("Cloud metadata, login and private files survive fresh requests, conflicts and failed integrity checks", async (t) => {
  const { remote, files } = simulate();
  const password = randomUUID();
  const doc = create("Pentest", "Example", "Synthetic", "Tester");
  const picture = Buffer.from("flattened PNG fixture");
  const first = await loadWorkspace(remote);
  t.after(() => first.sql.close());
  await requestDatabase.run(first.sql, async () => {
    assert.ok(login("Owner", password, true));
    assert.ok(save(doc, 0, false));
    const { id } = storePicture(doc.id, picture, 1, 1);
    doc.findings = [
      { ...newFinding(), pictures: [{ id, caption: "Sample", pixelated: false, reviewed: true }] },
    ];
    assert.ok(save(doc, 1, false));
    db()
      .prepare("INSERT INTO snapshots VALUES(?,?,?,?,?,?)")
      .run(doc.id, 2, JSON.stringify(doc), ...["pdf", "docx", "zip"].map((x) => Buffer.from(x)));
    assert.ok(await persist(db(), remote, 0, new Set()));
    assert.equal(files.size, 4);
    assert.equal(await persist(db(), remote, 0, new Set()), false);
    assert.equal(files.size, 4);
  });
  const { sql, revision } = await loadWorkspace(remote);
  t.after(() => sql.close());
  await requestDatabase.run(sql, async () => {
    assert.equal(revision, 1);
    assert.ok(verifyPassword(password));
    const info = maintenanceInfo("test");
    assert.equal(info.pictureBytes, picture.length);
    assert.equal(info.artifactBytes, 10);
    const previous = storedPictures(db());
    const undo = await materialize(sql, remote, doc.id);
    assert.deepEqual(Buffer.from(sql.prepare("select bytes from pictures").get().bytes), picture);
    undo();
    assert.ok(await persist(sql, remote, revision, previous));
    assert.equal(files.size, 4);
    const reset = await materialize(sql, remote);
    assert.equal(
      Buffer.from(sql.prepare("select docx from snapshots").get().docx).toString(),
      "docx",
    );
    reset();
    files.set(files.keys().next().value, Buffer.from("corrupt"));
    await assert.rejects(materialize(sql, remote), /verification/);
  });
});

test("Overlapping cloud requests keep independent owner state", async () => {
  await Promise.all(
    ["Alpha", "Beta"].map(async (name) => {
      const { sql } = await loadWorkspace(simulate().remote);
      try {
        await requestDatabase.run(sql, async () => {
          login(name, randomUUID(), true);
          await new Promise((resolve) => setImmediate(resolve));
          assert.equal(db().prepare("select name from owner").get().name, name);
        });
      } finally {
        sql.close();
      }
    }),
  );
});
