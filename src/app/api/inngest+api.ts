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
} from "@/server/inngest/functions";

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
