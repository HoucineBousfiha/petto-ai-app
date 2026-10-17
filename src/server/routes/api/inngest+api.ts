import { serve } from "inngest/edge";
import { inngest } from "@/server/inngest/client";
import {
  syncUser,
  updateUser,
  deleteUser,
  parsePetDescriptionJob,
  describePetPhotoJob,
  polishVoiceDescriptionJob,
  onPetCreated,
  onPetUpdated,
  onPetDeleted,
  onPetsBulkDeleted,
  processImageUpload,
  processImageDelete,
  purgeIdempotencyKeys,
} from "@/server/inngest/functions";
import {
  generateRoutineUnified,
  draftIntakeRoutine,
  onCarePlanCreated,
  onCarePlanUpdated,
  onCarePlanDeleted,
  onOccurrenceAction,
  markMissedCare,
} from "@/server/inngest/care-functions";
import {
  planCareReminders,
  deliverCareReminder,
} from "@/server/inngest/reminder-functions";
import { assistantReplyJob } from "@/server/inngest/assistant-functions";
import {
  petIntake,
  readPetDocuments,
  proposeDocumentReminders,
  applyPetIntake,
  removePetDocument,
  cleanupPetDocuments,
  cleanupOrphanDocuments,
  remindHealthEntry,
  buildHealthReport,
  purgeHealthReports,
} from "@/server/inngest/health-functions";
import { reportFailedJobs } from "@/server/inngest/monitoring-functions";
import { applyBillingEventJob, expireEntitlements, sendBillingEmail, syncBillingCustomer } from "@/server/inngest/billing-functions";

const handler = serve({
  client: inngest,
  functions: [
    syncUser,
    updateUser,
    deleteUser,
    purgeIdempotencyKeys,
    parsePetDescriptionJob,
    describePetPhotoJob,
    polishVoiceDescriptionJob,
    onPetCreated,
    onPetUpdated,
    onPetDeleted,
    onPetsBulkDeleted,
    processImageUpload,
    processImageDelete,
    generateRoutineUnified,
  draftIntakeRoutine,
    onCarePlanCreated,
    onCarePlanUpdated,
    onCarePlanDeleted,
    onOccurrenceAction,
    markMissedCare,
    planCareReminders,
    deliverCareReminder,
    assistantReplyJob,
    petIntake,
    readPetDocuments,
    proposeDocumentReminders,
    applyPetIntake,
    removePetDocument,
    cleanupPetDocuments,
    cleanupOrphanDocuments,
    remindHealthEntry,
    buildHealthReport,
    purgeHealthReports,
    applyBillingEventJob,
    expireEntitlements,
    sendBillingEmail,
    syncBillingCustomer,
    reportFailedJobs,
  ],
});

export async function GET(request: Request) {
  return handler(request);
}

export async function POST(request: Request) {
  return handler(request);
}

export async function PUT(request: Request) {
  return handler(request);
}
