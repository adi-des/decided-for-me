import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getAutocompleteCacheKey } from '@/lib/cache-keys'
import { autocompleteRequestSchema } from '@/lib/places-requests'
import { getGoogleApiKey } from '@/lib/server/google'
import { guardRequest } from '@/lib/server/request-guard'

export async function POST(request: NextRequest) {
  const refused = guardRequest(request, 'places-autocomplete', 60)
  if (refused) return refused

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid autocomplete request' }, { status: 400 })
  }

  const parsed = autocompleteRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid autocomplete request' }, { status: 400 })
  }

  const apiKey = getGoogleApiKey()
  if (!apiKey) {
    console.error('GOOGLE_MAPS_API_KEY is not set')
    return NextResponse.json({ error: 'Autocomplete is not configured' }, { status: 500 })
  }

  const { input, sessionToken, regionCode, bias } = parsed.data
  const locationBias = bias
    ? { circle: { center: { latitude: bias.lat, longitude: bias.lng }, radius: 50_000 } }
    : undefined

  const autocompleteRequest = {
    input,
    includedPrimaryTypes: ['geocode', 'establishment'], // addresses and businesses
    languageCode: 'en',
    ...(sessionToken ? { sessionToken } : {}),
    ...(regionCode ? { regionCode: regionCode.toUpperCase() } : {}),
    ...(locationBias ? { locationBias } : {}),
  }

  try {
    // The session token is left out of the cache key so identical inputs share
    // one cached response.
    const cacheKey = getAutocompleteCacheKey({ input, regionCode, locationBias })

    const data = await cachedApiCall(
      cacheKey,
      async () => {
        const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
          },
          body: JSON.stringify(autocompleteRequest),
        })

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Google Places Autocomplete failed: ${response.status} ${errorText}`)
        }

        return response.json()
      },
      getCacheTTL('autocomplete'),
      ['autocomplete']
    )

    return NextResponse.json(data)
  } catch (error) {
    console.error('Places autocomplete API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
