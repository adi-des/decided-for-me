import "server-only"
import { NextResponse } from "next/server"
import { isBot } from "@/lib/bot-detection"

type RateWindow = { count: number; resetAt: number }

const windows = new Map<string, RateWindow>()
const MAX_TRACKED_KEYS = 10_000
const WINDOW_MS = 60_000

function getClientIp(request: Request): string {
  // On Vercel these headers are set by the platform, not by the caller.
  const realIp = request.headers.get("x-real-ip")
  if (realIp) return realIp.trim()
  const forwardedFor = request.headers.get("x-forwarded-for")
  if (forwardedFor) return forwardedFor.split(",")[0].trim()
  return "unknown"
}

function makeRoom(now: number) {
  for (const [key, entry] of windows) {
    if (entry.resetAt <= now) windows.delete(key)
  }
  // Still full: drop the oldest entries (Map keeps insertion order).
  while (windows.size >= MAX_TRACKED_KEYS) {
    const oldest = windows.keys().next().value
    if (oldest === undefined) break
    windows.delete(oldest)
  }
}

/**
 * Fixed-window rate limit per client IP and route.
 *
 * Best effort: counts live in this server instance's memory, so they reset on
 * cold starts and are not shared between instances. Pair it with a platform
 * rule (Vercel Firewall) and Google Cloud quotas for a hard ceiling.
 */
export function rateLimit(request: Request, routeKey: string, limitPerMinute: number): NextResponse | null {
  const now = Date.now()
  const key = `${routeKey}:${getClientIp(request)}`

  let current = windows.get(key)
  if (!current || current.resetAt <= now) {
    if (!current && windows.size >= MAX_TRACKED_KEYS) makeRoom(now)
    current = { count: 0, resetAt: now + WINDOW_MS }
    windows.set(key, current)
  }

  current.count += 1
  if (current.count > limitPerMinute) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000))
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
    )
  }
  return null
}

/**
 * Shared gate for API routes: blocks known crawlers, then rate limits.
 * Returns a response to send back when the request is refused, otherwise null.
 */
export function guardRequest(request: Request, routeKey: string, limitPerMinute: number): NextResponse | null {
  if (isBot(request.headers.get("user-agent"))) {
    return NextResponse.json({ error: "API access not available for bots" }, { status: 403 })
  }
  return rateLimit(request, routeKey, limitPerMinute)
}
