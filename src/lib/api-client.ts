export type ApiError = {
  code: string;
  message: string;
  fields?: Record<string, string>;
  retryAfterSeconds?: number;
};
export type ApiResult<T = Record<string, unknown>> =
  { ok: true; data: T } | { ok: false; error: ApiError };

/** Fired on window after any successful save, so parts of the page that are not refreshed by the
 * server (the step sidebar's locks) can read the student's progress again. */
export const DATA_CHANGED_EVENT = "nc-data-changed";

function announceChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}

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
    if (res.ok && json?.ok) {
      announceChange();
      return { ok: true, data: json as T };
    }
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
    if (res.ok && json?.ok) {
      announceChange();
      return { ok: true, data: json as T };
    }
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
    if (res.ok && json?.ok) {
      announceChange();
      return { ok: true, data: json as T };
    }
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
