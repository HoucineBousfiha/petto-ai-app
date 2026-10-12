import { useSession } from "@clerk/expo";
import { useCallback, useEffect, useRef } from "react";
import { getLanguage } from "@/i18n";
import { LANGUAGE_HEADER } from "@/server/language";

export function useApi() {
  const { session } = useSession();
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const apiFetch = useCallback(
    async (
      path: string,
      options: RequestInit = {},
      config: { freshToken?: boolean; retries?: number } = {},
    ): Promise<any> => {
      const retries = config.retries ?? 0;
      const hasAuth = !!(options.headers as Record<string, string>)
        ?.Authorization;

      let authHeader: string;
      if (hasAuth) {
        authHeader = (options.headers as Record<string, string>).Authorization;
      } else {
        // A fresh token skips Clerk's cached one, e.g. after a long time offline.
        const token = await sessionRef.current?.getToken(
          config.freshToken ? { skipCache: true } : undefined,
        );
        if (!token) throw new Error("Not authenticated");
        authHeader = `Bearer ${token}`;
      }

      const res = await fetch(path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          // What the server writes for the owner (suggestions, AI summaries) comes back in it.
          [LANGUAGE_HEADER]: getLanguage(),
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
        const d = data as Record<string, string>;
        if (res.status === 503 && d.code === "user_provisioning") {
          if (retries < 3) {
            await new Promise((r) => setTimeout(r, 2000));
            return apiFetch(path, options, { ...config, retries: retries + 1 });
          }
        }
        // A token that expired on the way: once more with a new one.
        if (res.status === 401 && !hasAuth && !config.freshToken) {
          return apiFetch(path, options, { ...config, freshToken: true });
        }
        // The plan's limits are expected refusals the screens explain
        // themselves (a plan limit on Free opens the paywall).
        if (d.code !== "cap_reached" && d.code !== "daily_limit" && d.code !== "plan_limit") {
          // Names the request, so a 500 can be matched to the server's log of it.
          console.error(`[api] ${res.status} error on ${options.method ?? "GET"} ${path}:`, JSON.stringify(data));
        }
        const err = new Error(d.error || "Request failed") as Error & {
          status: number;
          code?: string;
          limit?: string;
          plan?: string;
        };
        err.status = res.status;
        err.code = d.code;
        // A plan limit says which limit and the owner's plan.
        if (d.limit) err.limit = d.limit;
        if (d.plan) err.plan = d.plan;
        throw err;
      }

      return data;
    },
    [],
  );

  return { apiFetch };
}
