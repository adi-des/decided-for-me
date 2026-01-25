import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getGeocodeCacheKey } from '@/lib/cache-keys'
import { isBot } from '@/lib/bot-detection'

export async function GET(request: NextRequest) {
  // Check if request is from a bot
  const userAgent = request.headers.get('user-agent')
  if (isBot(userAgent)) {
    console.log('Blocked geocode API call from bot:', userAgent)
    return NextResponse.json(
      { error: 'API access not available for bots' },
      { status: 403 }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const lat = searchParams.get('lat')
    const lng = searchParams.get('lng')

    if (!lat || !lng) {
      return NextResponse.json(
        { error: 'lat and lng parameters are required' },
        { status: 400 }
      )
    }

    const latNum = parseFloat(lat)
    const lngNum = parseFloat(lng)

    if (isNaN(latNum) || isNaN(lngNum)) {
      return NextResponse.json(
        { error: 'Invalid lat or lng values' },
        { status: 400 }
      )
    }

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 }
      )
    }

    // Generate cache key
    const cacheKey = getGeocodeCacheKey(latNum, lngNum)

    // Use cached API call with 30-day TTL
    const address = await cachedApiCall(
      cacheKey,
      async () => {
        // Use Google Geocoding REST API
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latNum},${lngNum}&key=${apiKey}`
        
        const response = await fetch(url)
        
        if (!response.ok) {
          throw new Error(`Geocoding API error: ${response.statusText}`)
        }
        
        const data = await response.json()
        
        if (data.status === 'OK' && data.results && data.results.length > 0) {
          return data.results[0].formatted_address
        }
        
        return null
      },
      getCacheTTL('geocode'),
      ['geocode']
    )

    return NextResponse.json({ address })
  } catch (error) {
    console.error('Geocoding API error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
