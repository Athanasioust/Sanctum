import { createTranslator } from "@/lib/i18n";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/locales";

/** Browser-side helpers for calling the REST API with consistent errors. */

/** The page's language, for code that runs outside React. */
export function browserTranslator() {
  const lang = document.documentElement.lang;
  return createTranslator(isLocale(lang) ? lang : DEFAULT_LOCALE);
}

export class ApiClientError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  url: string,
  options: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, headers, ...rest } = options;
  const res = await fetch(url, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;

  if (!res.ok) {
    let message =
      (data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : null) ??
      browserTranslator()("common.requestFailed", { status: String(res.status) });
    // Surface field-level validation errors ("Name is required") instead of the
    // generic top-level message, so forms can show what's actually wrong. The
    // server has already put them in the chosen language.
    const details = (data as { details?: unknown })?.details;
    if (Array.isArray(details) && details.length > 0) {
      const fieldMsgs = details
        .map((d) => {
          if (d && typeof d === "object" && "message" in d) {
            return String((d as { message: unknown }).message);
          }
          return String(d);
        })
        .filter((message, i, all) => message && all.indexOf(message) === i)
        .join("; ");
      if (fieldMsgs) message = fieldMsgs;
    }
    throw new ApiClientError(message, res.status, details);
  }

  return data as T;
}

export const api = {
  /** `signal` lets long-lived pollers abandon a request that never settles. */
  get: <T>(url: string, options?: { signal?: AbortSignal }) => request<T>(url, options),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "POST", json: body ?? {} }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PATCH", json: body ?? {} }),
  put: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PUT", json: body ?? {} }),
  /** Multipart POST — the browser sets the Content-Type boundary itself. */
  upload: <T>(url: string, formData: FormData) =>
    request<T>(url, { method: "POST", body: formData }),
  delete: <T>(url: string) => request<T>(url, { method: "DELETE" }),
};
