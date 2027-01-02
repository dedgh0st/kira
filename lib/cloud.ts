import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rotate } from "../scripts/credentials.mts";
import { digest, login, owner, requestDatabase, verifyPassword } from "./store.ts";
import {
  checkedRemote,
  loadWorkspace,
  objectPath,
  persist,
  removeFiles,
  storedPictures,
  type Remote,
} from "./cloud-store.ts";

export const cloudEnabled = () => Boolean(process.env.VERCEL || process.env.KIRA_CLOUD === "1");
const headers = { "Cache-Control": "private, no-store" };
const reply = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const locked = () => NextResponse.json({ cloud: true, setup: false }, { headers });
function connection(url: string, key: string, token?: string): Remote {
  return (path, init = {}) =>
    fetch(url + path, {
      ...init,
      cache: "no-store",
      redirect: "error",
      headers: {
        apikey: key,
        "content-type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...init.headers,
      },
    });
}
const credentials = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(12).max(256),
  name: z.string().trim().max(100),
  invite: z.string().nullable().optional(),
});
type Session = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { email: string; email_confirmed_at?: string; user_metadata?: { name?: string } };
};

export async function cloudRequest(
  r: NextRequest,
  execute: (r: NextRequest, remote: Remote) => Promise<Response>,
) {
  const url = process.env.KIRA_SUPABASE_URL,
    key = process.env.KIRA_PUBLISHABLE_KEY,
    identity = process.env.KIRA_OWNER_HASH;
  if (!url || !key || !identity || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))
    return reply("Private workspace is not configured.", 503);
  const action = r.nextUrl.searchParams.get("action");
  const post = r.method === "POST";
  if (post && (r.headers.get("x-kira") !== "1" || r.headers.get("sec-fetch-site") === "cross-site"))
    return reply("Origin rejected", 403);
  const sign = post && (action === "login" || action === "setup");
  const denied = () => (!post && !action ? locked() : reply("Sign in again to continue.", 401));
  const request = connection(url, key);
  let token = r.cookies.get("__Host-kira-access")?.value;
  const refresh = r.cookies.get("__Host-kira-refresh")?.value;
  let session: Session | undefined;
  let password = "";
  try {
    if (sign) {
      if (Number(r.headers.get("content-length")) > 4096) return reply("Invalid sign-in request.");
      const input = credentials.safeParse(await r.json());
      if (!input.success || digest(input.data.email) !== identity)
        return reply("Check your owner credentials.", 403);
      const { email, invite, name } = input.data;
      password = input.data.password;
      if (action === "setup") {
        if (!invite || !/^[0-9a-f]{64}$/.test(invite) || !name)
          return reply("Enter your activation code and display name.");
        // Confirm ownership by email but never grant a session through a redirect.
        // Discard the verifier and require an explicit password sign-in afterwards.
        const challenge = createHash("sha256").update(randomBytes(48)).digest("base64url");
        // Only trust the deployment's configured origin, never the incoming Host header.
        const site = process.env.KIRA_SITE_URL;
        if (site && !/^https:\/\/[a-z0-9.-]+\/?$/i.test(site))
          return reply("Invalid confirmation URL configuration.", 503);
        const redirect = site ? "?redirect_to=" + encodeURIComponent(new URL(site).origin) : "";
        const res = await request("/auth/v1/signup" + redirect, {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            data: { invite, name },
            code_challenge: challenge,
            code_challenge_method: "s256",
          }),
        });
        return res.ok
          ? NextResponse.json({ confirm: true }, { headers })
          : reply(
              "Activation unavailable. Check the code, email delivery or sign in if already registered.",
              403,
            );
      }
      const res = await request("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok)
        return reply("Check your password and confirm your owner email before signing in.", 403);
      session = (await res.json()) as Session;
      token = session.access_token;
    } else {
      if (!r.cookies.get("kira")) return denied();
      if (!token && refresh) {
        const res = await request("/auth/v1/token?grant_type=refresh_token", {
          method: "POST",
          body: JSON.stringify({ refresh_token: refresh }),
        });
        if (!res.ok) return denied();
        session = (await res.json()) as Session;
        token = session.access_token;
      }
    }
    if (!token) return denied();
    if (
      session &&
      (!session.user.email_confirmed_at || digest(session.user.email.toLowerCase()) !== identity)
    )
      return denied();
    const remote = connection(url, key, token);
    const { sql, revision } = await loadWorkspace(remote);
    try {
      return await requestDatabase.run(sql, async () => {
        const previous = storedPictures(sql);
        const changes = () => Number(sql.prepare("SELECT total_changes() AS n").get()?.n);
        const baseline = changes();
        let result: Response;
        if (sign && session) {
          // Supabase already verified the password. Keep portable backups usable offline.
          if (owner() && !verifyPassword(password)) rotate(sql, password);
          const name = z
            .string()
            .trim()
            .min(1)
            .max(100)
            .catch("Owner")
            .parse(session.user.user_metadata?.name);
          const local = login(name, password, !owner());
          if (!local) return denied();
          const ok = NextResponse.json({ ok: true }, { headers });
          ok.cookies.set("kira", local, {
            secure: true,
            httpOnly: true,
            sameSite: "strict",
            path: "/",
            maxAge: 43200,
          });
          result = ok;
        } else {
          const active = sql
            .prepare("select 1 from sessions where hash=? and expires>?")
            .get(digest(r.cookies.get("kira")?.value || ""), Date.now());
          if (!active) return denied();
          if (post && action === "upload") {
            const path = "pending/" + randomUUID();
            const signed = await checkedRemote(
              await remote("/storage/v1/object/upload/sign/kira-private/" + path, {
                method: "POST",
                body: "{}",
              }),
            );
            const { url: link } = await signed.json();
            result = NextResponse.json({ path, url: url + "/storage/v1" + link }, { headers });
          } else if (post && action === "apply") {
            const { path } = z
              .object({ path: z.string().regex(/^pending\/[0-9a-f-]{36}$/) })
              .parse(await r.json());
            try {
              const blob = await checkedRemote(await remote(objectPath + path));
              const target = new URL(r.url);
              target.searchParams.set("action", "image");
              const data = await blob.arrayBuffer();
              const updated = new Headers(r.headers);
              updated.set("content-length", String(data.byteLength));
              result = await execute(
                new NextRequest(target, { method: "POST", headers: updated, body: data }),
                remote,
              );
            } finally {
              await removeFiles(remote, [path]).catch(() =>
                console.warn("Pending upload cleanup failed"),
              );
            }
          } else {
            const next = post && action === "password" ? (await r.clone().json()).next : null;
            result = await execute(r, remote);
            if (result.ok && next) {
              const res = await remote("/auth/v1/user", {
                method: "PUT",
                body: JSON.stringify({ password: next }),
              });
              if (!res.ok)
                return reply(
                  "Cloud password update rejected. Check the new password and retry.",
                  409,
                );
            }
          }
        }
        if (changes() !== baseline && action !== "export" && !(action === "backup" && result.ok)) {
          if (!(await persist(sql, remote, revision, previous)))
            return reply("Workspace changed. Copy your edits and reload.", 409);
        }
        const out = new NextResponse(result.body, {
          status: result.status,
          headers: result.headers,
        });
        if (post && result.ok && (action === "logout" || action === "password")) {
          await remote("/auth/v1/logout?scope=" + (action === "password" ? "global" : "local"), {
            method: "POST",
          }).catch(() => null);
          for (const name of ["__Host-kira-access", "__Host-kira-refresh"])
            out.cookies.set(name, "", { path: "/", secure: true, httpOnly: true, maxAge: 0 });
        } else if (session) {
          const flags = { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/" };
          out.cookies.set("__Host-kira-access", session.access_token, {
            ...flags,
            maxAge: Math.max(1, session.expires_in - 90),
          });
          out.cookies.set("__Host-kira-refresh", session.refresh_token, {
            ...flags,
            maxAge: 43200,
          });
        }
        return out;
      });
    } finally {
      sql.close();
    }
  } catch {
    return reply("Cloud workspace unavailable. Retry or sign in again.", 503);
  }
}
