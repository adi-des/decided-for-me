import { z } from "zod"

// Request bodies the browser sends to our /api/places routes. The server
// validates them and builds the Google request itself, so callers cannot pick
// the Google query, page size, field mask or endpoint.

/** Google session tokens: URL-safe base64, at most 36 characters (a UUID fits). */
const sessionToken = z.string().regex(/^[A-Za-z0-9_-]{1,36}$/)
const latitude = z.number().min(-90).max(90)
const longitude = z.number().min(-180).max(180)

export const searchRequestSchema = z.object({
  location: z.string().trim().min(2).max(200),
  lat: latitude,
  lng: longitude,
  radiusMeters: z.number().int().min(500).max(10_000),
  cuisine: z.enum(["all", "asian", "western"]),
  priceLevels: z.array(z.number().int().min(1).max(4)).min(1).max(4),
  minRating: z.number().min(0).max(5),
  openNow: z.boolean(),
})
export type SearchRequest = z.infer<typeof searchRequestSchema>

export const autocompleteRequestSchema = z.object({
  input: z.string().trim().min(1).max(200),
  sessionToken: sessionToken.optional(),
  regionCode: z.string().regex(/^[A-Za-z]{2}$/).optional(),
  bias: z.object({ lat: latitude, lng: longitude }).optional(),
})
export type AutocompleteRequest = z.infer<typeof autocompleteRequestSchema>

export const placeDetailsRequestSchema = z.object({
  placeId: z.string().regex(/^[A-Za-z0-9_-]{1,512}$/),
  sessionToken: sessionToken.optional(),
})
export type PlaceDetailsRequest = z.infer<typeof placeDetailsRequestSchema>

export const photoRequestSchema = z.object({
  photoName: z
    .string()
    .max(1024)
    .regex(/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/),
  maxWidth: z.coerce.number().int().min(16).max(800).default(400),
  maxHeight: z.coerce.number().int().min(16).max(800).default(400),
})

/** A new autocomplete session token (UUID where the browser supports it). */
export function newSessionToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  // crypto.randomUUID is missing on plain-http origins other than localhost.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}
