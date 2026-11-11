import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getGeocodeCacheKey } from '@/lib/cache-keys'
import { getGoogleApiKey } from '@/lib/server/google'
import { guardRequest } from '@/lib/server/request-guard'

export async function GET(request: NextRequest) {
  const refused = guardRequest(request, 'geocode', 10)
  if (refused) return refused

  const { searchParams } = new URL(request.url)
  const latNum = parseFloat(searchParams.get('lat') ?? '')
  const lngNum = parseFloat(searchParams.get('lng') ?? '')

  if (
    !Number.isFinite(latNum) || latNum < -90 || latNum > 90 ||
    !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180
  ) {
    return NextResponse.json({ error: 'Invalid lat or lng values' }, { status: 400 })
  }

  const apiKey = getGoogleApiKey()
  if (!apiKey) {
    console.error('GOOGLE_MAPS_API_KEY is not set')
    return NextResponse.json({ error: 'Geocoding is not configured' }, { status: 500 })
  }

  try {
    // Use cached API call with 30-day TTL
    const address = await cachedApiCall(
      getGeocodeCacheKey(latNum, lngNum),
      async () => {
        const query = new URLSearchParams({ latlng: `${latNum},${lngNum}`, key: apiKey })
        const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${query}`)

        if (!response.ok) {
          throw new Error(`Geocoding API error: ${response.status}`)
        }

        const data = await response.json()
        if (data.status === 'OK' && data.results && data.results.length > 0) {
          return data.results[0].formatted_address as string
        }
        return null
      },
      getCacheTTL('geocode'),
      ['geocode']
    )

    return NextResponse.json({ address })
  } catch (error) {
    console.error('Geocoding API error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
