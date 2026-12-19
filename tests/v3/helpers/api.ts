import type { NextRequest } from "next/server";

type RouteHandler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Response | Promise<Response>;

export interface CallOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  rawBody?: string;
}

/** Builds a real Request the way Next does and calls the exported route handler. */
export async function callRoute(
  handler: RouteHandler,
  path: string,
  options: CallOptions = {},
): Promise<Response> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers({ host: "localhost", ...(options.headers ?? {}) });
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
  } else if (options.body !== undefined && method !== "GET" && method !== "HEAD") {
    body = JSON.stringify(options.body);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
  }
  const request = new Request(`http://localhost${path}`, { method, headers, body });
  const context = { params: Promise.resolve(options.params ?? {}) };
  return handler(request, context);
}

export async function readJson<T = unknown>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text.trim()) return undefined as T;
  return JSON.parse(text) as T;
}

export function expectErrorShape(body: unknown): {
  error: string;
  code?: string;
  requestId?: string;
  retryable?: boolean;
} {
  if (!body || typeof body !== "object") throw new Error("error body must be an object");
  const record = body as Record<string, unknown>;
  if (typeof record.error !== "string" || !record.error.trim())
    throw new Error("error body must have an error string");
  return record as { error: string; code?: string; requestId?: string; retryable?: boolean };
}

/** Header bundle for an authenticated household member request. */
export function sessionHeaders(token: string, workspaceId?: number): Record<string, string> {
  return {
    cookie: `penny-user=${token}`,
    ...(workspaceId === undefined ? {} : { "x-workspace-id": String(workspaceId) }),
  };
}

export type { NextRequest };
