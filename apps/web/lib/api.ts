"use client";
import { supabase } from "./supabase";
import { NOT_CONNECTED, apiBase } from "./api-base";

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) {
    super(message);
  }
}

/** Calls apps/api with the current Supabase session token. */
export async function api<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError("unauthenticated", "Please sign in again.", 401);
  const base = apiBase();
  if (!base) throw new ApiError("not_configured", NOT_CONNECTED, 503);   // else this would ask the web server, whose 404 reads as an empty account
  const res = await fetch(`${base}/v1${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init.idempotencyKey && { "idempotency-key": init.idempotencyKey }),
      ...init.headers,
    },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error?.code ?? "internal", body.error?.message ?? res.statusText, res.status, body.error?.details);
  return body as T;
}
