import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { challenge, enroll, listFactors, signOut } from "../lib/cloud-mfa.ts";
import { loadWorkspace, WorkspaceAccessDenied } from "../lib/cloud-store.ts";

const id = randomUUID();
const base = "/auth/v1/factors/" + id;
const user = { email: "test@example.test", email_confirmed_at: "2026-01-01" };
const session = { user, access_token: "new", refresh_token: "renew", expires_in: 3600 };

test("MFA rejects an invalid code before submitting or returning credentials", async () => {
  const unexpected = () => assert.fail("unexpected remote call");
  assert.equal(await challenge(unexpected, id, "123"), undefined);
  assert.equal(await challenge(unexpected, id, "12345a"), undefined);
  assert.equal(
    await challenge(async () => new Response(null, { status: 429 }), id, "123456"),
    undefined,
  );
  const denied = async (path) =>
    path.endsWith("/challenge")
      ? Response.json({ id: randomUUID() })
      : new Response(null, { status: 403 });
  assert.equal(await challenge(denied, id, "123456"), undefined);
});

test("MFA pairs a new challenge with the factor and returns rotated credentials", async () => {
  const challengeId = randomUUID();
  const calls = [];
  const mock = async (path, options) => {
    calls.push(path);
    assert.equal(options.method, "POST");
    if (path === base + "/challenge") return Response.json({ id: challengeId });
    assert.deepEqual(JSON.parse(options.body), { challenge_id: challengeId, code: "012345" });
    return Response.json(session);
  };
  assert.deepEqual(await challenge(mock, id, "012345"), session);
  assert.deepEqual(calls, [base + "/challenge", base + "/verify"]);
});

test("enrollment only replaces Kira's unfinished TOTP pairing", async () => {
  const stale = {
    id,
    status: "unverified",
    factor_type: "totp",
    friendly_name: "Kira authenticator",
  };
  const calls = [];
  const mock = async (path, options) => {
    calls.push([path, options.method]);
    if (options.method === "DELETE") return new Response(null, { status: 204 });
    return Response.json({ id, totp: { secret: "dummy", qr_code: "<svg/>", uri: "not-returned" } });
  };
  assert.equal(await enroll(mock, [{ ...stale, status: "verified" }]), undefined);
  const result = await enroll(mock, [
    stale,
    { ...stale, id: randomUUID(), friendly_name: "Another device" },
  ]);
  assert.deepEqual(calls, [
    [base, "DELETE"],
    ["/auth/v1/factors", "POST"],
  ]);
  assert.deepEqual(result, { id, secret: "dummy", qr: "data:image/svg+xml;base64,PHN2Zy8+" });
});

test("provider failure does not turn into an empty factor list or workspace", async () => {
  const down = async () => new Response(null, { status: 503 });
  await assert.rejects(listFactors(down));
  await assert.rejects(loadWorkspace(down), /unavailable/);
  for (const response of [
    Response.json([]),
    new Response(null, { status: 401 }),
    new Response(null, { status: 403 }),
  ])
    await assert.rejects(
      loadWorkspace(async () => response),
      WorkspaceAccessDenied,
    );
});

test("signing out other devices keeps the current Supabase session", async () => {
  assert.equal(
    await signOut(async (path, options) => {
      assert.equal(path, "/auth/v1/logout?scope=others");
      assert.equal(options.method, "POST");
      return new Response(null, { status: 204 });
    }, "others"),
    true,
  );
  assert.equal(await signOut(async () => new Response(null, { status: 500 }), "others"), false);
});
