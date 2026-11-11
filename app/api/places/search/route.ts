import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getSearchCacheKey } from '@/lib/cache-keys'
import { searchRequestSchema } from '@/lib/places-requests'
import { getGoogleApiKey } from '@/lib/server/google'
import { guardRequest } from '@/lib/server/request-guard'

const CUISINE_QUERY = {
  all: 'restaurants',
  asian: 'Asian restaurants',
  western: 'Western European restaurants',
} as const

const PRICE_LEVELS: Record<number, string> = {
  1: 'PRICE_LEVEL_INEXPENSIVE',
  2: 'PRICE_LEVEL_MODERATE',
  3: 'PRICE_LEVEL_EXPENSIVE',
  4: 'PRICE_LEVEL_VERY_EXPENSIVE',
}

// Google bills Text Search by the most expensive field requested. Keep this to
// fields the app uses. In particular, do not add places.reviews: it moves every
// search into the Enterprise + Atmosphere tier.
const FIELD_MASK = [
  'places.id',
  'places.name',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.location',
  'places.rating',
  'places.priceLevel',
  'places.photos',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.regularOpeningHours',
  'places.types',
  'places.googleMapsUri',
  'places.businessStatus',
  'places.userRatingCount',
].join(',')

export async function POST(request: NextRequest) {
  const refused = guardRequest(request, 'places-search', 20)
  if (refused) return refused

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid search request' }, { status: 400 })
  }

  const parsed = searchRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid search request' }, { status: 400 })
  }

  const apiKey = getGoogleApiKey()
  if (!apiKey) {
    console.error('GOOGLE_MAPS_API_KEY is not set')
    return NextResponse.json({ error: 'Search is not configured' }, { status: 500 })
  }

  const params = parsed.data
  const searchRequest = {
    textQuery: `${CUISINE_QUERY[params.cuisine]} in ${params.location}`,
    pageSize: 20,
    includedType: 'restaurant',
    locationBias: {
      circle: {
        center: { latitude: params.lat, longitude: params.lng },
        radius: params.radiusMeters,
      },
    },
    priceLevels: params.priceLevels.map((level) => PRICE_LEVELS[level]),
    ...(params.minRating > 0 ? { minRating: params.minRating } : {}),
    ...(params.openNow ? { openNow: true } : {}),
  }

  try {
    const cacheKey = getSearchCacheKey(searchRequest)

    // Use cached API call with dynamic TTL (shorter for openNow queries)
    const data = await cachedApiCall(
      cacheKey,
      async () => {
        const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': FIELD_MASK,
          },
          body: JSON.stringify(searchRequest),
        })

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Google Places Text Search failed: ${response.status} ${errorText}`)
        }

        const result = await response.json()
        console.log('Google Places Text Search returned places:', result.places?.length || 0)
        return result
      },
      getCacheTTL('search', { openNow: params.openNow }),
      ['places-search', params.openNow ? 'places-search-opennow' : 'places-search-all']
    )

    return NextResponse.json(data)
  } catch (error) {
    console.error('Places search API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
