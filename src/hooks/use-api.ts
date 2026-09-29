import { useSession } from "@clerk/expo";
import { useCallback, useEffect, useRef } from "react";

export function useApi() {
  const { session } = useSession();
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const apiFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const hasAuth = !!(options.headers as Record<string, string>)
        ?.Authorization;

      let authHeader: string;
      if (hasAuth) {
        authHeader = (options.headers as Record<string, string>).Authorization;
      } else {
        const token = await sessionRef.current?.getToken();
        if (!token) throw new Error("Not authenticated");
        authHeader = `Bearer ${token}`;
      }

      const res = await fetch(path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          ...options.headers,
        },
      });

      let data: any;
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        console.error(
          `[api] Non-JSON response (${res.status}):`,
          text.slice(0, 500),
        );
        throw new Error(`Server returned non-JSON response (${res.status})`);
      }

      if (!res.ok) {
        console.error(`[api] ${res.status} error:`, JSON.stringify(data));
        const d = data as Record<string, string>;
        const err = new Error(d.error || "Request failed") as Error & {
          status: number;
          code?: string;
        };
        err.status = res.status;
        err.code = d.code;
        throw err;
      }

      return data;
    },
    [],
  );

  return { apiFetch };
}
