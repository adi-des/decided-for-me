import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getPhotoCacheKey } from '@/lib/cache-keys'
import { photoRequestSchema } from '@/lib/places-requests'
import { getGoogleApiKey } from '@/lib/server/google'
import { guardRequest } from '@/lib/server/request-guard'

// Asks Google for a photo's own short-lived URL and redirects the browser to
// it, so image bytes never pass through (or sit in the memory of) this server.
export async function GET(request: NextRequest) {
  const refused = guardRequest(request, 'places-photo', 60)
  if (refused) return refused

  const { searchParams } = new URL(request.url)
  const parsed = photoRequestSchema.safeParse({
    photoName: searchParams.get('photoName') ?? undefined,
    maxWidth: searchParams.get('maxWidth') ?? undefined,
    maxHeight: searchParams.get('maxHeight') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid photo request' }, { status: 400 })
  }

  const apiKey = getGoogleApiKey()
  if (!apiKey) {
    console.error('GOOGLE_MAPS_API_KEY is not set')
    return NextResponse.json({ error: 'Photos are not configured' }, { status: 500 })
  }

  const { photoName, maxWidth, maxHeight } = parsed.data

  try {
    const photoUri = await cachedApiCall(
      getPhotoCacheKey(photoName, maxWidth, maxHeight),
      async () => {
        const query = new URLSearchParams({
          maxWidthPx: String(maxWidth),
          maxHeightPx: String(maxHeight),
          skipHttpRedirect: 'true',
        })
        // photoName is validated above, so this can only address a Places photo.
        // The key goes in a header so it never appears in a URL or a log line.
        const response = await fetch(`https://places.googleapis.com/v1/${photoName}/media?${query}`, {
          headers: { 'X-Goog-Api-Key': apiKey },
        })

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Google Place Photo failed: ${response.status} ${errorText}`)
        }

        const data = await response.json()
        if (typeof data.photoUri !== 'string' || !data.photoUri.startsWith('https://')) {
          throw new Error('Google Place Photo response had no usable photoUri')
        }
        return data.photoUri as string
      },
      getCacheTTL('photo'),
      ['place-photo']
    )

    return NextResponse.redirect(photoUri, {
      status: 302,
      // Google's photo URLs are short-lived, so keep this well under their lifetime.
      headers: { 'Cache-Control': 'private, max-age=1800' },
    })
  } catch (error) {
    console.error('Place photo API error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Photo unavailable' }, { status: 502 })
  }
}
