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
} from "@/server/inngest/functions";
import {
  generateRoutineUnified,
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

const handler = serve({
  client: inngest,
  functions: [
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
    generateRoutineUnified,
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
