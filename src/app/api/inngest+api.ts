import { serve } from "inngest/edge";
import { inngest } from "@/server/inngest/client";
import {
  syncUser,
  updateUser,
  deleteUser,
  parsePetDescriptionJob,
  onPetCreated,
  onPetUpdated,
  onPetDeleted,
  onPetsBulkDeleted,
  processImageUpload,
  processImageDelete,
} from "@/server/inngest/functions";
import {
  generateAiRoutine,
  generateManualSuggestions,
  onCarePlanCreated,
  onCarePlanUpdated,
  onCarePlanDeleted,
  onOccurrenceAction,
  scheduleOccurrenceTimers,
  careOverdueCron,
  onOccurrenceDue,
} from "@/server/inngest/care-functions";

const handler = serve({
  client: inngest,
  functions: [
    syncUser,
    updateUser,
    deleteUser,
    parsePetDescriptionJob,
    onPetCreated,
    onPetUpdated,
    onPetDeleted,
    onPetsBulkDeleted,
    processImageUpload,
    processImageDelete,
    generateAiRoutine,
    generateManualSuggestions,
    onCarePlanCreated,
    onCarePlanUpdated,
    onCarePlanDeleted,
    onOccurrenceAction,
    scheduleOccurrenceTimers,
    careOverdueCron,
    onOccurrenceDue,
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
