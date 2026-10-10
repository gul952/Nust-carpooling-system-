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

/** Wraps a POST handler: same-origin check plus uniform JSON error responses. */
export function apiRoute<C = unknown>(
  handler: (request: Request, ctx: C) => Promise<Response>,
) {
  return async (request: Request, ctx: C): Promise<Response> => {
    try {
      assertSameOrigin(request);
      return await handler(request, ctx);
    } catch (err) {
      if (err instanceof ValidationError) {
        return jsonError(422, "VALIDATION", err.message, { fields: err.fields });
      }
      if (err instanceof AuthError) {
        return jsonError(err.status, err.code, err.message, {
          ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
        });
      }
      if (err instanceof AuthHttpError)
        return jsonError(err.status, err.code, err.message);
      console.error("unhandled API error", err);
      return jsonError(500, "SERVER_ERROR", "Something went wrong. Please try again.");
    }
  };
}
