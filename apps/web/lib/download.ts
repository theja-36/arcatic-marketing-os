"use client";
import { supabase } from "./supabase";
import { NOT_CONNECTED, apiBase } from "./api-base";

/** Downloads a file from the API (which needs the bearer token, so a plain link can't be used). */
export async function downloadFromApi(path: string) {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again.");
  const base = apiBase();
  if (!base) throw new Error(NOT_CONNECTED);
  const res = await fetch(`${base}/v1${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message ?? res.statusText);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "download";
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
