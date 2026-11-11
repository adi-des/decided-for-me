import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getPlaceDetailsCacheKey } from '@/lib/cache-keys'
import { placeDetailsRequestSchema } from '@/lib/places-requests'
import { getGoogleApiKey } from '@/lib/server/google'
import { guardRequest } from '@/lib/server/request-guard'

export async function POST(request: NextRequest) {
  const refused = guardRequest(request, 'places-details', 20)
  if (refused) return refused

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid place details request' }, { status: 400 })
  }

  const parsed = placeDetailsRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid place details request' }, { status: 400 })
  }

  const apiKey = getGoogleApiKey()
  if (!apiKey) {
    console.error('GOOGLE_MAPS_API_KEY is not set')
    return NextResponse.json({ error: 'Place details are not configured' }, { status: 500 })
  }

  const { placeId, sessionToken } = parsed.data

  try {
    // Use cached API call with 7-day TTL
    const data = await cachedApiCall(
      getPlaceDetailsCacheKey(placeId),
      async () => {
        // placeId is validated above, so it can only name a place.
        const url = new URL(`https://places.googleapis.com/v1/places/${placeId}`)
        // Passing the autocomplete session token ends the session, so Google
        // bills the preceding autocomplete requests as one session.
        if (sessionToken) url.searchParams.set('sessionToken', sessionToken)

        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'id,formattedAddress,location,displayName',
          },
        })

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Google Place Details failed: ${response.status} ${errorText}`)
        }

        return response.json()
      },
      getCacheTTL('details'),
      ['place-details', `place-${placeId}`]
    )

    return NextResponse.json(data)
  } catch (error) {
    console.error('Places details API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
