import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "local";
  return req.headers.get("x-real-ip") || "local";
}

const hits = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, message: string) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) throw new HttpError(429, message);
  recent.push(now);
  hits.set(key, recent);
}

function allowedOrigins() {
  const extra = (process.env.SITE_URLS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  const origins = new Set<string>(extra);
  if (site) origins.add(site.replace(/\/$/, ""));
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return origins;
}

function assertMutation(req: Request) {
  rateLimit(`all:${clientIp(req)}`, 200, 60_000, "Too many requests. Try again in a minute.");
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 100_000) throw new HttpError(413, "Request is too large.");
  const origin = req.headers.get("origin");

  console.log("AUTH CHECK", {
  origin,
  xgth: req.headers.get("x-gth"),
  allowed: [...allowedOrigins()],
});

if (req.headers.get("x-gth") !== "1" || !origin || !allowedOrigins().has(origin)) {
  throw new HttpError(403, "Blocked request.");
}
}

export function handle(fn: (req: Request, params: Record<string, string>) => Promise<Response> | Response) {
  return async (req: Request, ctx: { params: { path?: string[] } | Promise<{ path?: string[] }> }) => {
    try {
      assertMutation(req);
      const params = await ctx.params;
      const parts = params.path || [];
      const found = matchRoute(req.method, parts);
      if (!found) return json({ error: "Not found." }, 404);
      if (found === "method") return json({ error: "Method not allowed." }, 405);
      return await fn(req, found);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      if (err instanceof ZodError) return json({ error: err.issues[0]?.message || "Invalid input." }, 400);
      console.error(err instanceof Error ? err.message : err);
      return json({ error: "Server error." }, 500);
    }
  };
}

type RouteHit = Record<string, string> | "method";

const ROUTES: { method: string; pattern: string }[] = [
  { method: "POST", pattern: "auth/register" },
  { method: "POST", pattern: "auth/login" },
  { method: "POST", pattern: "auth/logout" },
  { method: "GET", pattern: "auth/me" },
  { method: "GET", pattern: "public/home" },
  { method: "GET", pattern: "public/settings" },
  { method: "POST", pattern: "public/coupons/validate" },
  { method: "POST", pattern: "public/reviews" },
  { method: "GET", pattern: "me/courses" },
  { method: "GET", pattern: "me/courses/:id" },
  { method: "GET", pattern: "me/media/:courseId/:lessonId/:kind" },
  { method: "POST", pattern: "me/progress" },
  { method: "GET", pattern: "me/signals" },
  { method: "GET", pattern: "me/announcements" },
  { method: "GET", pattern: "me/webinars" },
  { method: "POST", pattern: "me/webinars/:id/register" },
  { method: "POST", pattern: "me/payments" },
  { method: "GET", pattern: "admin/c/:n" },
  { method: "POST", pattern: "admin/c/:n" },
  { method: "PUT", pattern: "admin/c/:n/:id" },
  { method: "DELETE", pattern: "admin/c/:n/:id" },
  { method: "GET", pattern: "admin/users" },
  { method: "POST", pattern: "admin/users" },
  { method: "PATCH", pattern: "admin/users/:id" },
  { method: "DELETE", pattern: "admin/users/:id" },
  { method: "POST", pattern: "admin/users/:id/reset" },
  { method: "POST", pattern: "admin/staff" },
  { method: "POST", pattern: "admin/payments/:id/verify" },
  { method: "PUT", pattern: "admin/settings" },
  { method: "POST", pattern: "admin/upload-url" },
  { method: "GET", pattern: "admin/enrollments" },
  { method: "POST", pattern: "admin/enrollments" },
];

function matchPattern(pattern: string, parts: string[]) {
  const bits = pattern.split("/");
  if (bits.length !== parts.length) return null;
  const params: Record<string, string> = { _pattern: pattern };
  for (let i = 0; i < bits.length; i++) {
    if (bits[i].startsWith(":")) params[bits[i].slice(1)] = decodeURIComponent(parts[i]);
    else if (bits[i] !== parts[i]) return null;
  }
  return params;
}

export function matchRoute(method: string, parts: string[]): RouteHit | null {
  const samePath = ROUTES.filter((route) => matchPattern(route.pattern, parts));
  if (samePath.length === 0) return null;
  const hit = samePath.find((route) => route.method === method);
  if (!hit) return "method";
  return matchPattern(hit.pattern, parts);
}

export async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}
