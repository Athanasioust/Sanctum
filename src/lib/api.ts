import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { markSearchStale } from "@/lib/search/stale";
import type { $ZodIssue } from "zod/v4/core";
import en from "@/lib/i18n/dictionaries/en.json";
import type { TranslationKey, TranslationParams } from "@/lib/i18n";
import { getTranslation } from "@/lib/i18n/server";

/**
 * Error type that route handlers can throw to produce a clean HTTP response.
 *
 * `message` is a dictionary key ("err.campaignNotFound") for anything a person
 * can run into; `apiRoute` answers in the chosen language. A message that isn't
 * a key goes out as written, which is for technical errors nobody meets by
 * using the app.
 */
export class ApiError extends Error {
  status: number;
  details?: unknown;
  params?: TranslationParams;
  constructor(message: string, status = 400, details?: unknown, params?: TranslationParams) {
    super(message);
    this.status = status;
    this.details = details;
    this.params = params;
  }
}

type FieldIssue = { path: string; message: string; params?: TranslationParams };

/** A zod complaint as a dictionary key; our own messages in validators.ts already are one. */
function fieldIssue(issue: $ZodIssue): FieldIssue {
  const path = issue.path.join(".");
  if (issue.message in en) return { path, message: issue.message };
  if (issue.code === "too_big") {
    const params = { max: Number(issue.maximum) };
    if (issue.origin === "string") return { path, message: "err.tooLong", params };
    if (issue.origin === "number") return { path, message: "err.numberMax", params };
  }
  if (issue.code === "too_small" && issue.origin === "number") {
    return { path, message: "err.numberMin", params: { min: Number(issue.minimum) } };
  }
  return { path, message: "err.validation" };
}

async function translatedError(err: ApiError): Promise<Response> {
  const { t } = await getTranslation();
  const say = (message: string, params?: TranslationParams) => t(message as TranslationKey, params);
  const details = Array.isArray(err.details)
    ? (err.details as FieldIssue[]).map((d) => ({ path: d.path, message: say(d.message, d.params) }))
    : err.details;
  return errorResponse(say(err.message, err.params), err.status, details);
}

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function errorResponse(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

/** Safely read a JSON request body, returning {} on empty/invalid bodies. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

/** Validate `data` against a zod schema, throwing ApiError(400) on failure. */
export function parseBody<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ApiError("err.validation", 422, result.error.issues.map(fieldIssue));
  }
  return result.data;
}

/** Parse a route param into a positive integer id, throwing ApiError(400). */
export function requireId(value: string | undefined): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ApiError("err.invalidId", 400);
  }
  return n;
}

type RouteCtx<P> = { params: Promise<P> };

/**
 * Wrap a route handler with consistent error handling. Handlers may throw
 * ApiError for expected failures; anything else becomes a 500.
 */
export function apiRoute<P = Record<string, string>>(
  fn: (req: Request, ctx: RouteCtx<P>) => Promise<Response> | Response,
) {
  return async (req: Request, ctx: RouteCtx<P>) => {
    // Any write may change what global search should find.
    if (req.method !== "GET" && req.method !== "HEAD") markSearchStale();
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return await translatedError(err);
      }
      console.error("[api] unhandled error:", err);
      return await translatedError(new ApiError("err.internal", 500));
    }
  };
}
