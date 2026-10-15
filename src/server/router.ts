// Every API route, served by the one Expo Router route src/app/api/[...path]+api.ts.
//
// Expo bundles each `+api` file under src/app on its own, each with its own copy
// of Drizzle, Clerk, zod, Inngest… 48 of them came to 58 MB, too much for EAS
// Hosting (Cloudflare Workers) to start ("Script startup exceeded CPU time
// limit"). Served from one route, they share one bundle. The handlers live in
// src/server/routes/api/, at the path they answer: pets/[id]+api.ts is /api/pets/[id].
//
// A new route: add its file there and a line below. The order is Expo Router's:
// exact paths first, then the most specific dynamic ones, as it matched them.

import * as me from "./routes/api/me+api";
import * as pets from "./routes/api/pets+api";
import * as health from "./routes/api/health+api";
import * as inngest from "./routes/api/inngest+api";
import * as careLogs from "./routes/api/care/logs+api";
import * as carePlans from "./routes/api/care/plans+api";
import * as petsIntake from "./routes/api/pets/intake+api";
import * as pushTokens from "./routes/api/push-tokens+api";
import * as billingSync from "./routes/api/billing/sync+api";
import * as imagekitAuth from "./routes/api/imagekit/auth+api";
import * as petsAiParse from "./routes/api/pets/ai-parse+api";
import * as notifications from "./routes/api/notifications+api";
import * as petDocuments from "./routes/api/pet-documents+api";
import * as webhooksClerk from "./routes/api/webhooks/clerk+api";
import * as assistantUsage from "./routes/api/assistant/usage+api";
import * as careOccurrences from "./routes/api/care/occurrences+api";
import * as careSuggestions from "./routes/api/care/suggestions+api";
import * as assistantMessages from "./routes/api/assistant/messages+api";
import * as billingMockReset from "./routes/api/billing/mock/reset+api";
import * as billingMockCancel from "./routes/api/billing/mock/cancel+api";
import * as billingEntitlement from "./routes/api/billing/entitlement+api";
import * as petsDescribePhoto from "./routes/api/pets/describe-photo+api";
import * as webhooksRevenuecat from "./routes/api/webhooks/revenuecat+api";
import * as billingMockSubscribe from "./routes/api/billing/mock/subscribe+api";
import * as petsVoiceDescription from "./routes/api/pets/voice-description+api";
import * as careOccurrencesAction from "./routes/api/care/occurrences/action+api";
import * as pushTokensLocalReminders from "./routes/api/push-tokens/local-reminders+api";
import * as petHealthEntryReminder from "./routes/api/pets/[id]/health/[entryId]/reminder+api";
import * as petHealthEntry from "./routes/api/pets/[id]/health/[entryId]+api";
import * as petHealthReport from "./routes/api/pets/[id]/health-reports/[reportId]+api";
import * as assistantMessageActivities from "./routes/api/assistant/messages/[id]/activities+api";
import * as assistantMessageHealthEntries from "./routes/api/assistant/messages/[id]/health-entries+api";
import * as assistantMessage from "./routes/api/assistant/messages/[id]+api";
import * as carePlan from "./routes/api/care/plans/[id]+api";
import * as notification from "./routes/api/notifications/[id]+api";
import * as petDocumentComplete from "./routes/api/pet-documents/[id]/complete+api";
import * as petDocumentFile from "./routes/api/pet-documents/[id]/file+api";
import * as petDocument from "./routes/api/pet-documents/[id]+api";
import * as petDocumentsOfPet from "./routes/api/pets/[id]/documents+api";
import * as petHealth from "./routes/api/pets/[id]/health+api";
import * as petHealthReports from "./routes/api/pets/[id]/health-reports+api";
import * as petImage from "./routes/api/pets/[id]/image+api";
import * as aiParseJob from "./routes/api/pets/ai-parse/[jobId]+api";
import * as describePhotoJob from "./routes/api/pets/describe-photo/[jobId]+api";
import * as intakeConfirm from "./routes/api/pets/intake/[id]/confirm+api";
import * as intake from "./routes/api/pets/intake/[id]+api";
import * as voiceDescriptionJob from "./routes/api/pets/voice-description/[jobId]+api";
import * as pet from "./routes/api/pets/[id]+api";
import { pathPattern } from "./route-match";

type Handler = (request: Request) => Response | Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>>;

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
type Method = (typeof METHODS)[number];

const ROUTES: [path: string, module: RouteModule][] = [
  ["/api/me", me],
  ["/api/pets", pets],
  ["/api/health", health],
  ["/api/inngest", inngest],
  ["/api/care/logs", careLogs],
  ["/api/care/plans", carePlans],
  ["/api/pets/intake", petsIntake],
  ["/api/push-tokens", pushTokens],
  ["/api/billing/sync", billingSync],
  ["/api/imagekit/auth", imagekitAuth],
  ["/api/pets/ai-parse", petsAiParse],
  ["/api/notifications", notifications],
  ["/api/pet-documents", petDocuments],
  ["/api/webhooks/clerk", webhooksClerk],
  ["/api/assistant/usage", assistantUsage],
  ["/api/care/occurrences", careOccurrences],
  ["/api/care/suggestions", careSuggestions],
  ["/api/assistant/messages", assistantMessages],
  ["/api/billing/mock/reset", billingMockReset],
  ["/api/billing/mock/cancel", billingMockCancel],
  ["/api/billing/entitlement", billingEntitlement],
  ["/api/pets/describe-photo", petsDescribePhoto],
  ["/api/webhooks/revenuecat", webhooksRevenuecat],
  ["/api/billing/mock/subscribe", billingMockSubscribe],
  ["/api/pets/voice-description", petsVoiceDescription],
  ["/api/care/occurrences/action", careOccurrencesAction],
  ["/api/push-tokens/local-reminders", pushTokensLocalReminders],
  ["/api/pets/[id]/health/[entryId]/reminder", petHealthEntryReminder],
  ["/api/pets/[id]/health/[entryId]", petHealthEntry],
  ["/api/pets/[id]/health-reports/[reportId]", petHealthReport],
  ["/api/assistant/messages/[id]/activities", assistantMessageActivities],
  ["/api/assistant/messages/[id]/health-entries", assistantMessageHealthEntries],
  ["/api/assistant/messages/[id]", assistantMessage],
  ["/api/care/plans/[id]", carePlan],
  ["/api/notifications/[id]", notification],
  ["/api/pet-documents/[id]/complete", petDocumentComplete],
  ["/api/pet-documents/[id]/file", petDocumentFile],
  ["/api/pet-documents/[id]", petDocument],
  ["/api/pets/[id]/documents", petDocumentsOfPet],
  ["/api/pets/[id]/health", petHealth],
  ["/api/pets/[id]/health-reports", petHealthReports],
  ["/api/pets/[id]/image", petImage],
  ["/api/pets/ai-parse/[jobId]", aiParseJob],
  ["/api/pets/describe-photo/[jobId]", describePhotoJob],
  ["/api/pets/intake/[id]/confirm", intakeConfirm],
  ["/api/pets/intake/[id]", intake],
  ["/api/pets/voice-description/[jobId]", voiceDescriptionJob],
  ["/api/pets/[id]", pet],
];

const MATCHERS = ROUTES.map(([path, module]) => ({ path, pattern: pathPattern(path), module }));

/** Runs the handler for the request's path and method: 404 for no route, 405 for no method. */
export function dispatch(request: Request): Response | Promise<Response> {
  const pathname = new URL(request.url).pathname;
  const route = MATCHERS.find((candidate) => candidate.pattern.test(pathname));
  if (!route) return Response.json({ error: "Not found" }, { status: 404 });
  const handler = route.module[request.method as Method];
  if (!handler) return new Response(null, { status: 405, headers: { Allow: allowedMethods(route.module) } });
  return handler(request);
}

function allowedMethods(module: RouteModule): string {
  return METHODS.filter((method) => module[method]).join(", ");
}
