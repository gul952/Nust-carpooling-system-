import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AuthError } from "@/lib/auth/service";

export class ValidationError extends Error {
  constructor(readonly fields: Record<string, string>) {
    super(Object.values(fields)[0] ?? "Invalid input");
  }
}

export function jsonOk(body: Record<string, unknown> = {}, init?: ResponseInit) {
  return Response.json({ ok: true, ...body }, init);
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json({ ok: false, error: { code, message, ...extra } }, { status });
}

/**
 * CSRF defence in depth (cookies are also SameSite=Lax): state-changing requests must come
 * from our own origin.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host)
    throw new AuthHttpError(403, "BAD_ORIGIN", "Request not allowed.");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AuthHttpError(403, "BAD_ORIGIN", "Request not allowed.");
  }
  if (originHost !== host)
    throw new AuthHttpError(403, "BAD_ORIGIN", "Request not allowed.");
}

export class AuthHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  const raw = await request.json().catch(() => null);
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  throw new ValidationError(fields);
}

/** One place that turns any error into the uniform JSON error response. */
function errorResponse(err: unknown): Response {
  if (err instanceof ValidationError) {
    return jsonError(422, "VALIDATION", err.message, { fields: err.fields });
  }
  if (err instanceof AuthError) {
    const res = jsonError(err.status, err.code, err.message, {
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    });
    if (err.status === 429 && err.retryAfterSeconds)
      res.headers.set("Retry-After", String(err.retryAfterSeconds));
    return res;
  }
  if (err instanceof AuthHttpError) return jsonError(err.status, err.code, err.message);
  // Next.js uses thrown errors for its own control flow (for example "this page reads the session, so
  // it cannot be built ahead of time"). Those must reach Next.js, not be logged and answered as a 500.
  unstable_rethrow(err);
  console.error("unhandled API error", err);
  return jsonError(500, "SERVER_ERROR", "Something went wrong. Please try again.");
}

/** Wraps a state-changing handler: same-origin check plus uniform JSON error responses. */
export function apiRoute<C = unknown>(
  handler: (request: Request, ctx: C) => Promise<Response>,
) {
  return async (request: Request, ctx: C): Promise<Response> => {
    try {
      assertSameOrigin(request);
      return await handler(request, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/**
 * Wraps a read-only (GET) handler. No origin check is needed for reads (cookies are SameSite=Lax and
 * we send no CORS headers, so other sites cannot read the response), and the response is marked
 * private and uncacheable.
 */
export function apiGet(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      const res = await handler(request);
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    } catch (err) {
      const res = errorResponse(err);
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  };
}
