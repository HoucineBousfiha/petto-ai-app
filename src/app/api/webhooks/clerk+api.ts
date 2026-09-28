import { Webhook } from "svix";
import { inngest } from "@/server/inngest/client";

export async function POST(request: Request) {
  const signingSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!signingSecret) {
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

  return Response.json({ received: true });
}
