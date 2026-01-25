import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getSearchCacheKey } from '@/lib/cache-keys'
import { isBot } from '@/lib/bot-detection'

export async function POST(request: NextRequest) {
  // Check if request is from a bot
  const userAgent = request.headers.get('user-agent')
  if (isBot(userAgent)) {
    console.log('Blocked search API call from bot:', userAgent)
    return NextResponse.json(
      { error: 'API access not available for bots' },
      { status: 403 }
    )
  }

  try {
    const body = await request.json()
    const { textQuery, includedType, maxResultCount, locationBias, openNow, minRating, priceLevels } = body

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps API key not configured. Please set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in your .env.local file.' },
        { status: 500 }
      )
    }

    if (apiKey === 'your_actual_api_key_here') {
      return NextResponse.json(
        { error: 'Please replace the placeholder API key with your actual Google Maps API key in .env.local' },
        { status: 500 }
      )
    }

    // Generate cache key
    const cacheKey = getSearchCacheKey({
      textQuery,
      includedType,
      locationBias,
      openNow,
      minRating,
      priceLevels,
    })

    // Use cached API call with dynamic TTL (shorter for openNow queries)
    const data = await cachedApiCall(
      cacheKey,
      async () => {
        // Build the request for the new Google Places API (Text Search)
        const searchRequest: any = {
          textQuery: textQuery,
          pageSize: maxResultCount || 20,
        }

        // Add optional parameters
        if (includedType) {
          searchRequest.includedType = includedType
        }
        if (locationBias) {
          searchRequest.locationBias = locationBias
        }
        if (openNow !== undefined) {
          searchRequest.openNow = openNow
        }
        if (minRating !== undefined) {
          searchRequest.minRating = minRating
        }
        if (priceLevels) {
          searchRequest.priceLevels = priceLevels
        }

        console.log('Making request to Google Places API with:', {
          url: 'https://places.googleapis.com/v1/places:searchText',
          textQuery: textQuery,
          includedType: includedType,
          apiKeyLength: apiKey.length
        })

        // Call the new Google Places API Text Search endpoint
        const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.id,places.name,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.rating,places.priceLevel,places.photos,places.reviews,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.types,places.googleMapsUri,places.businessStatus,places.userRatingCount'
          },
          body: JSON.stringify(searchRequest)
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error('Google Places API error:', {
            status: response.status,
            statusText: response.statusText,
            error: errorText
          })
          
          if (response.status === 403) {
            throw new Error(`Google Places API access forbidden. Please check: 1) API key is valid, 2) Places API (New) is enabled, 3) Billing is set up, 4) API key restrictions are correct. Error: ${errorText}`)
          }
          
          throw new Error(`Google Places API error: ${response.statusText} - ${errorText}`)
        }

        const result = await response.json()
        console.log('Google Places API success, found places:', result.places?.length || 0)
        return result
      },
      getCacheTTL('search', { openNow }),
      ['places-search', openNow ? 'places-search-opennow' : 'places-search-all']
    )

    return NextResponse.json(data)

  } catch (error) {
    console.error('Places search API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
} 