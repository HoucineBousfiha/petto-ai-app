import { verifyToken } from "@clerk/backend";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { users } from "./db/schema";

export type AuthenticatedUser = {
  clerkId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  timezone: string | null;
  language: string | null;
};

export class AuthError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function authenticateRequest(
  request: Request,
): Promise<AuthenticatedUser> {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new AuthError("Missing or invalid Authorization header", 401);
  }

  const token = authHeader.slice(7);

  let clerkUserId: string;
  try {
    const result = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY!,
    });
    clerkUserId = result.sub;
  } catch {
    throw new AuthError("Invalid or expired token", 401);
  }

  const maxRetries = 5;
  const retryDelay = 1000;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.clerkId, clerkUserId))
      .limit(1);

    if (user) {
      return {
        clerkId: user.clerkId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        timezone: user.timezone,
        language: user.language,
      };
    }

    if (attempt < maxRetries - 1) {
      await sleep(retryDelay);
    }
  }

  throw new AuthError(
    "Your account is still being set up. Please try again in a moment.",
    503,
    "user_provisioning",
  );
}
