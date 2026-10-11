import { requireOptionalNativeModule } from "expo";
import * as FileSystem from "expo-file-system/legacy";
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import { useApi } from "./use-api";
import { useEntitlement } from "./use-entitlement";
import { canExportReport } from "@/server/plan/limits";
import { handlePlanLimit, openPaywall } from "@/utils/paywall";

/** A4, as the server lays the document out (REPORT_PAGE in src/server/health/report.ts). */
const PAGE = { width: 595, height: 842, margin: 32 };
const POLL_MS = 1000;
/** Past this the export stops waiting and says so. */
const GIVE_UP_MS = 60_000;

// Native modules: a build made before they were added doesn't have them, and
// the export then asks for an update instead of failing.
const HAS_PRINT = !!requireOptionalNativeModule("ExpoPrint");
const HAS_SHARING = !!requireOptionalNativeModule("ExpoSharing");

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A file name every phone and mail app accepts: letters of any script, digits, spaces and dashes. */
function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "PETTO";
}

/**
 * Exports a pet's health record as a PDF in the app's language: Inngest writes
 * the document, the device prints it to a PDF (so Arabic is shaped and laid out
 * right to left), and the share sheet saves or sends it.
 */
export function useHealthReport(pet: { id: string; name: string } | null) {
  const { apiFetch } = useApi();
  const { plan, ensure } = useEntitlement();
  const [exporting, setExporting] = useState(false);
  const running = useRef(false);

  const exportPdf = useCallback(async () => {
    if (!pet || running.current) return;
    const t = getT();
    const copy = t.healthRecords.report;
    // The PDF is part of Plus: Free sees what Plus adds instead (the server refuses it too).
    const fresh = await ensure();
    if (!canExportReport(fresh?.plan ?? "free")) {
      openPaywall("healthReportExport");
      return;
    }
    if (!HAS_PRINT || !HAS_SHARING) {
      Alert.alert(copy.export, copy.needsUpdate);
      return;
    }
    running.current = true;
    setExporting(true);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { reportId } = (await apiFetch(
        `/api/pets/${pet.id}/health-reports?timezone=${encodeURIComponent(timezone)}`,
        { method: "POST" },
      )) as { reportId: string };

      // Inngest writes it in a second or two.
      const started = Date.now();
      let html: string | null = null;
      while (Date.now() - started < GIVE_UP_MS) {
        await wait(POLL_MS);
        const report = (await apiFetch(`/api/pets/${pet.id}/health-reports/${reportId}`)) as {
          status: "pending" | "ready" | "failed";
          html?: string;
        };
        if (report.status === "ready" && report.html) {
          html = report.html;
          break;
        }
        if (report.status === "failed") break;
      }
      if (!html) throw new Error("Report not ready");

      const Print = await import("expo-print");
      const Sharing = await import("expo-sharing");
      const { uri } = await Print.printToFileAsync({
        html,
        width: PAGE.width,
        height: PAGE.height,
        margins: { top: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, right: PAGE.margin },
      });

      // A name the owner recognises when they save or send it, not a random one.
      const named = `${FileSystem.cacheDirectory}${safeFileName(copy.fileName(pet.name))}.pdf`;
      await FileSystem.deleteAsync(named, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: named });

      await Sharing.shareAsync(named, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: copy.shareTitle(pet.name),
      });
    } catch (err) {
      if (handlePlanLimit(err)) return;
      console.warn("[health-report] Export failed:", (err as Error).message);
      const t = getT();
      Alert.alert(t.common.somethingWentWrong, /network/i.test((err as Error).message) ? t.common.checkConnection : t.healthRecords.report.failed);
    } finally {
      running.current = false;
      setExporting(false);
    }
  }, [apiFetch, ensure, pet]);

  /** Free: the export opens the paywall, and the button wears a small Plus mark. */
  return { exportPdf, exporting, needsPlus: !canExportReport(plan) };
}
