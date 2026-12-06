import "server-only";

import { timingSafeEqual } from "node:crypto";

/**
 * Vercel Cron requests include `Authorization: Bearer <CRON_SECRET>` when the
 * CRON_SECRET environment variable is set. We also accept `x-cron-secret` so an
 * external scheduler can call the endpoint.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : (request.headers.get("x-cron-secret") ?? "").trim();

  if (!token) return false;

  const provided = Buffer.from(token);
  const expected = Buffer.from(secret);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

export function isCronConfigured(): boolean {
  return Boolean(process.env.CRON_SECRET?.trim());
}
