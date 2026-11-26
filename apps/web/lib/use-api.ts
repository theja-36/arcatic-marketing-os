"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { reportLoadFailure } from "./load-failure";

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<number>();
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(undefined);
      setStatus(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
      setStatus(e instanceof ApiError ? e.status : undefined);
      // 4xx answers are the screen's business; a server or network failure is announced on every screen
      if (!(e instanceof ApiError) || e.status >= 500) reportLoadFailure();
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, status, loading, reload };
}
