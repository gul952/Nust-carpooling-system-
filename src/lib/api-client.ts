export type ApiError = {
  code: string;
  message: string;
  fields?: Record<string, string>;
  retryAfterSeconds?: number;
};
export type ApiResult<T = Record<string, unknown>> =
  { ok: true; data: T } | { ok: false; error: ApiError };

/** Small typed wrapper over fetch for our JSON API. Never throws. */
export async function postJson<T = Record<string, unknown>>(
  url: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      error: json?.error ?? {
        code: "SERVER_ERROR",
        message: "Something went wrong. Please try again.",
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK",
        message: "Could not reach the server. Check your connection.",
      },
    };
  }
}

/** PUT variant of postJson. */
export async function putJson<T = Record<string, unknown>>(
  url: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      error: json?.error ?? {
        code: "SERVER_ERROR",
        message: "Something went wrong. Please try again.",
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK",
        message: "Could not reach the server. Check your connection.",
      },
    };
  }
}

/** DELETE variant of postJson. */
export async function deleteJson<T = Record<string, unknown>>(
  url: string,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      error: json?.error ?? {
        code: "SERVER_ERROR",
        message: "Something went wrong. Please try again.",
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK",
        message: "Could not reach the server. Check your connection.",
      },
    };
  }
}
