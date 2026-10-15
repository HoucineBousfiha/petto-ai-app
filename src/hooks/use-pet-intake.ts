import { useEffect, useState } from "react";
import { useApi } from "./use-api";
import type { IntakeDocumentStatus, IntakeProposal } from "@/server/health/types";

export type IntakeStatus = "pending" | "reading" | "ready" | "failed" | "confirmed" | "applied";

export type IntakeView = {
  id: string;
  status: IntakeStatus;
  source: "describe" | "form" | "documents";
  errorCode: string | null;
  documents: IntakeDocumentStatus[];
  proposal: IntakeProposal | null;
};

/** Quick at first (most intakes land 3 to 6 seconds in), then easing off. */
function pollDelay(attempt: number): number {
  if (attempt < 8) return 800;
  if (attempt < 20) return 2000;
  return 3500;
}
/** Past this the review stops waiting and says so. */
const GIVE_UP_MS = 4 * 60 * 1000;

/**
 * Polls the shared Add a pet intake until its proposal is ready (or it
 * failed), so the loading screen can say honestly what it's doing.
 */
export function usePetIntake(intakeId: string | null | undefined) {
  const { apiFetch } = useApi();
  const [view, setView] = useState<IntakeView | null>(null);
  const [error, setError] = useState<"offline" | "timeout" | "failed" | null>(null);

  useEffect(() => {
    if (!intakeId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempt = 0;
    let networkErrors = 0;
    const started = Date.now();

    const poll = async () => {
      if (cancelled) return;
      try {
        const next = (await apiFetch(`/api/pets/intake/${intakeId}`)) as IntakeView;
        if (cancelled) return;
        networkErrors = 0;
        setView(next);
        if (next.status === "ready" || next.status === "failed") return;
      } catch (err) {
        if (cancelled) return;
        // A dropped connection or two is waited out; more than that is said.
        if (++networkErrors >= 4) {
          setError(/network/i.test((err as Error).message) ? "offline" : "failed");
          return;
        }
      }
      if (Date.now() - started > GIVE_UP_MS) {
        setError("timeout");
        return;
      }
      timer = setTimeout(poll, pollDelay(attempt++));
    };
    timer = setTimeout(poll, 800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [intakeId, apiFetch]);

  return { view, error };
}
