import type { State } from "./model";
async function checked(r: Response) {
  if (!r.ok)
    throw Error(
      await r
        .json()
        .then((v) => v.error)
        .catch(() => "Request failed. Please retry."),
    );
  return r;
}
export const loadState = () =>
  fetch("/api", { cache: "no-store" })
    .then(checked)
    .then((r) => r.json() as Promise<State>);
export function send(action: string, data: unknown) {
  return fetch("/api?action=" + action, {
    method: "POST",
    headers: { "x-kira": "1" },
    body: data instanceof Blob ? data : JSON.stringify(data),
  }).then(checked);
}
export const imageURL = (id: string) => "/api?action=image&id=" + id;
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong";
}
export async function download(response: Response) {
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = response.headers.get("content-disposition")?.split('"')[1] || "Kira";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function loadSnapshot(id: string, version: number, signal: AbortSignal) {
  const query = new URLSearchParams({ action: "snapshot", id, version: String(version) });
  const res = await checked(await fetch("/api?" + query, { cache: "no-store", signal }));
  return res.json() as Promise<import("./model").Report>;
}
