import { type ZodSchema } from "zod";
import { authenticateRequest, AuthError, type AuthenticatedUser } from "./auth";
import { DEFAULT_LANGUAGE, LANGUAGE_HEADER, toLanguage, type Language } from "./language";

type ApiContext = {
  user: AuthenticatedUser;
  body: unknown;
};

type ApiHandler = (ctx: ApiContext, request: Request) => Promise<Response>;

/** The language the app is in, for anything worded for the owner; English when it doesn't say. */
export function requestLanguage(request: Request): Language {
  return toLanguage(request.headers.get(LANGUAGE_HEADER)) ?? DEFAULT_LANGUAGE;
}

export function jsonResponse(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export function errorResponse(
  message: string,
  status: number,
  code?: string,
) {
  return Response.json({ error: message, code }, { status });
}

export function withAuth(handler: ApiHandler) {
  return async (request: Request) => {
    try {
      const user = await authenticateRequest(request);
      let body: unknown = null;
      if (request.method !== "GET" && request.method !== "HEAD") {
        try {
          body = await request.clone().json();
        } catch {
          body = null;
        }
      }
      return await handler({ user, body }, request);
    } catch (err) {
      return handleApiError(err);
    }
  };
}

export function validateBody<T>(schema: ZodSchema<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues
      .map((e) => `${e.path.join(".")}: ${e.message}`)
      .join("; ");
    throw new ValidationError(message);
  }
  return result.data;
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * An expected refusal a route explains to the app: a missing pet (404), a cap
 * reached (422, "cap_reached"), a file that isn't allowed. The message is ours.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return errorResponse(err.message, err.status, err.code);
  }
  if (err instanceof ValidationError) {
    return errorResponse(err.message, 400, "validation_error");
  }
  if (err instanceof AuthError) {
    return errorResponse(err.message, err.status, err.code);
  }
  if (err instanceof SyntaxError) {
    console.error("JSON parse error in API:", err.message);
    return errorResponse("Failed to process AI response", 502, "ai_parse_error");
  }
  if (err instanceof Error) {
    console.error(`[api] Unhandled error: ${err.message}`, err.stack);
  } else {
    console.error("[api] Unhandled error:", err);
  }
  return errorResponse("Internal server error", 500);
}
