import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getPlaceDetailsCacheKey } from '@/lib/cache-keys'
import { isBot } from '@/lib/bot-detection'

export async function POST(request: NextRequest) {
  // Check if request is from a bot
  const userAgent = request.headers.get('user-agent')
  if (isBot(userAgent)) {
    console.log('Blocked place details API call from bot:', userAgent)
    return NextResponse.json(
      { error: 'API access not available for bots' },
      { status: 403 }
    )
  }

  try {
    const body = await request.json()
    const { placeId, sessionToken } = body

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 }
      )
    }

    if (!placeId) {
      return NextResponse.json(
        { error: 'placeId is required' },
        { status: 400 }
      )
    }

    console.log('Getting place details for:', { placeId, sessionToken })

    // Use cached API call with 7-day TTL
    const cacheKey = getPlaceDetailsCacheKey(placeId)
    const data = await cachedApiCall(
      cacheKey,
      async () => {
        // Call the new Google Places API Place Details endpoint
        const response = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'id,formattedAddress,location,displayName'
          }
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error('Google Places Details API error:', {
            status: response.status,
            statusText: response.statusText,
            error: errorText
          })
          
          throw new Error(`Google Places Details API error: ${response.statusText} - ${errorText}`)
        }

        const result = await response.json()
        console.log('Google Places Details API success for place:', result.displayName?.text || placeId)
        return result
      },
      getCacheTTL('details'),
      ['place-details', `place-${placeId}`]
    )

    return NextResponse.json(data)

  } catch (error) {
    console.error('Places details API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
} 