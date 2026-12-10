"use client";
import { App } from "antd";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

/** API 呼び出し + エラートースト + 画面再取得 */
export function useApi() {
  const { message } = App.useApp();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const call = useCallback(
    async <T = unknown,>(method: string, url: string, body?: unknown, opts: { success?: string; refresh?: boolean } = {}): Promise<T | null> => {
      setLoading(true);
      try {
        const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          message.error(data.error ?? `エラーが発生しました (${res.status})`);
          if (res.status === 401) router.push("/login");
          return null;
        }
        if (opts.success) message.success(opts.success);
        if (opts.refresh !== false) router.refresh();
        return data as T;
      } catch {
        message.error("通信エラーが発生しました");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [message, router],
  );
  return { call, loading };
}
