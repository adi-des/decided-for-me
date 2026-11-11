import "server-only"

let warnedAboutLegacyName = false
const LEGACY_KEY_NAME = ["NEXT", "PUBLIC", "GOOGLE_MAPS_API_KEY"].join("_")

/**
 * The Google Maps Platform key, for server code only.
 *
 * Never give this variable a NEXT_PUBLIC_ prefix: Next.js copies NEXT_PUBLIC_
 * values into the JavaScript it sends to every browser.
 */
export function getGoogleApiKey(): string | null {
  const key = process.env.GOOGLE_MAPS_API_KEY
  if (key) return key

  // Transitional fallback so a deploy does not break before the variable is
  // renamed. Remove once GOOGLE_MAPS_API_KEY is set everywhere.
  // Looked up by a computed name on purpose: Next.js bakes a literal
  // process.env.NEXT_PUBLIC_* reference into the build output as plain text.
  const legacyKey = process.env[LEGACY_KEY_NAME]
  if (legacyKey) {
    if (!warnedAboutLegacyName) {
      console.warn(
        "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is deprecated. Rotate the key and set it as GOOGLE_MAPS_API_KEY instead."
      )
      warnedAboutLegacyName = true
    }
    return legacyKey
  }

  return null
}
