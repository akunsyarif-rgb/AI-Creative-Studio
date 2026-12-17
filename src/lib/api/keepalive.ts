import { timingSafeEqual } from "node:crypto";

export interface KeepaliveDeps {
  /** `CRON_SECRET`. Vercel sends it as `Authorization: Bearer <secret>` on scheduled calls. */
  secret: string | undefined;
  /** One cheap read against the database so the project counts as active. */
  touch: () => Promise<void>;
}

const noStore = { "Cache-Control": "no-store" };

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily scheduled call that keeps the Appwrite project from being paused for inactivity (free plans are paused after
 * about a week without activity). Fails closed: without a configured secret, or with a wrong one, it does nothing.
 * It never returns details about the database or errors.
 */
export async function handleKeepalive(request: Request, deps: KeepaliveDeps): Promise<Response> {
  if (!deps.secret || deps.secret.length < 16) {
    return Response.json({ ok: false, error: "not_configured" }, { status: 503, headers: noStore });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !sameSecret(token, deps.secret)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401, headers: noStore });
  }
  try {
    await deps.touch();
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("keepalive_failed", error instanceof Error ? error.name : "unknown");
    return Response.json({ ok: false, error: "database_unreachable" }, { status: 502, headers: noStore });
  }
}
