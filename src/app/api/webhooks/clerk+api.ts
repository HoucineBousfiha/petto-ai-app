import { Webhook } from "svix";
import { inngest } from "@/server/inngest/client";
import { reportServerError } from "@/server/report-error";
import { afterResponse } from "@/server/tracing";

const WHERE = "api POST /api/webhooks/clerk";

export async function POST(request: Request) {
  const signingSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!signingSecret) {
    // Every new account would go without its users row.
    afterResponse(() => reportServerError(WHERE, new Error("CLERK_WEBHOOK_SIGNING_SECRET is not set")));
    return Response.json(
      { error: "CLERK_WEBHOOK_SIGNING_SECRET is not set" },
      { status: 500 },
    );
  }

  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return Response.json({ error: "Missing svix headers" }, { status: 400 });
  }

  const body = await request.text();

  const wh = new Webhook(signingSecret);

  try {
    wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  const event = JSON.parse(body) as {
    type: string;
    data: Record<string, unknown>;
  };

  try {
    switch (event.type) {
      case "user.created":
        await inngest.send({ name: "clerk/user.created", data: event.data });
        break;
      case "user.updated":
        await inngest.send({ name: "clerk/user.updated", data: event.data });
        break;
      case "user.deleted":
        await inngest.send({ name: "clerk/user.deleted", data: event.data });
        break;
    }
  } catch (err) {
    // Clerk retries on a 500; Sentry hears of it in case the retries fail too.
    afterResponse(() => reportServerError(WHERE, err, { clerkEvent: event.type }));
    return Response.json({ error: "Couldn't queue the event" }, { status: 500 });
  }

  return Response.json({ received: true });
}
