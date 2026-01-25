import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, generateCacheKey, getCacheTTL } from '@/lib/cache'
import { getAutocompleteCacheKey } from '@/lib/cache-keys'
import { isBot } from '@/lib/bot-detection'

export async function POST(request: NextRequest) {
  // Check if request is from a bot
  const userAgent = request.headers.get('user-agent')
  if (isBot(userAgent)) {
    console.log('Blocked autocomplete API call from bot:', userAgent)
    return NextResponse.json(
      { error: 'API access not available for bots' },
      { status: 403 }
    )
  }

  try {
    const body = await request.json()
    const { input, sessionToken, locationBias, includedPrimaryTypes, languageCode, regionCode } = body

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 }
      )
    }

    // Generate cache key (exclude sessionToken from cache key for better cache hits)
    const cacheKey = getAutocompleteCacheKey({
      input,
      regionCode,
      locationBias,
    })

    // Use cached API call with 24-hour TTL
    const data = await cachedApiCall(
      cacheKey,
      async () => {
        // Build the request for the new Google Places API (Autocomplete)
        const autocompleteRequest: any = {
          input: input,
        }

        // Add optional parameters
        if (sessionToken) {
          autocompleteRequest.sessionToken = sessionToken
        }
        if (locationBias) {
          autocompleteRequest.locationBias = locationBias
        }
        if (includedPrimaryTypes) {
          autocompleteRequest.includedPrimaryTypes = includedPrimaryTypes
        }
        if (languageCode) {
          autocompleteRequest.languageCode = languageCode
        }
        if (regionCode) {
          autocompleteRequest.regionCode = regionCode
        }

        console.log('Making autocomplete request to Google Places API with:', {
          url: 'https://places.googleapis.com/v1/places:autocomplete',
          input: input,
          regionCode: regionCode,
          hasLocationBias: !!locationBias,
          sessionToken: sessionToken,
          apiKeyLength: apiKey.length
        })

        // Call the new Google Places API Autocomplete endpoint
        const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
          },
          body: JSON.stringify(autocompleteRequest)
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error('Google Places Autocomplete API error:', {
            status: response.status,
            statusText: response.statusText,
            error: errorText
          })
          
          throw new Error(`Google Places Autocomplete API error: ${response.statusText} - ${errorText}`)
        }

        const result = await response.json()
        console.log('Google Places Autocomplete API success:', {
          foundSuggestions: result.suggestions?.length || 0,
          regionCode: regionCode,
          hasLocationBias: !!locationBias
        })
        return result
      },
      getCacheTTL('autocomplete'),
      ['autocomplete']
    )

    return NextResponse.json(data)

  } catch (error) {
    console.error('Places autocomplete API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
} 