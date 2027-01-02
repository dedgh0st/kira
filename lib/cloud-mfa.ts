import { z } from "zod";
import type { Remote } from "./cloud-store.ts";

const factors = z.array(
  z.object({
    id: z.uuid(),
    status: z.string(),
    factor_type: z.string(),
    friendly_name: z.string().nullish(),
  }),
);
const user = z.object({
  email: z.email(),
  email_confirmed_at: z.string(),
  user_metadata: z.object({ name: z.string().optional() }).passthrough().optional(),
  factors: factors.nullish(),
});
export const sessionSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
  user,
});
export type Session = z.infer<typeof sessionSchema>;
const path = "/auth/v1/factors";
const label = "Kira authenticator";
const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

export async function listFactors(remote: Remote) {
  const response = await remote("/auth/v1/user");
  if (!response.ok) throw Error("Could not read authentication settings");
  return user.parse(await response.json()).factors ?? [];
}

export async function challenge(remote: Remote, id: string, code: string) {
  if (!/^\d{6}$/.test(code)) return;
  const base = path + "/" + z.uuid().parse(id);
  const start = await remote(base + "/challenge", post({}));
  if (!start.ok) return;
  const challenge_id = z.uuid().parse((await start.json()).id);
  const result = await remote(base + "/verify", post({ challenge_id, code }));
  if (result.ok) return sessionSchema.parse(await result.json());
}

// Never return a provider session, the original QR markup, or an enrollment
// secret outside the single authenticated setup response.
export async function enroll(remote: Remote, current: Awaited<ReturnType<typeof listFactors>>) {
  if (current.some((f) => f.status === "verified")) return;
  for (const f of current) {
    if (f.friendly_name === label && f.factor_type === "totp" && f.status === "unverified") {
      const removed = await remote(path + "/" + f.id, { method: "DELETE" });
      if (!removed.ok) return;
    }
  }
  const response = await remote(
    path,
    post({ friendly_name: label, factor_type: "totp", issuer: "Kira" }),
  );
  if (!response.ok) return;
  const { id, totp } = z
    .object({
      id: z.uuid(),
      totp: z.object({ qr_code: z.string().min(1), secret: z.string().min(1) }),
    })
    .parse(await response.json());
  return {
    id,
    secret: totp.secret,
    qr: "data:image/svg+xml;base64," + Buffer.from(totp.qr_code).toString("base64"),
  };
}

export async function removeFactor(remote: Remote, id: string) {
  return (await remote(path + "/" + z.uuid().parse(id), { method: "DELETE" })).ok;
}

export async function signOut(remote: Remote, scope: "local" | "others" | "global") {
  const res = await remote("/auth/v1/logout?scope=" + scope, { method: "POST" });
  return res.ok;
}
