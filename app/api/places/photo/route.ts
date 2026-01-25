import { NextRequest, NextResponse } from 'next/server'
import { cachedApiCall, getCacheTTL } from '@/lib/cache'
import { getPhotoCacheKey } from '@/lib/cache-keys'
import { isBot } from '@/lib/bot-detection'

export async function GET(request: NextRequest) {
  // Check if request is from a bot
  const userAgent = request.headers.get('user-agent')
  if (isBot(userAgent)) {
    console.log('Blocked photo API call from bot:', userAgent)
    return NextResponse.json(
      { error: 'API access not available for bots' },
      { status: 403 }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const photoName = searchParams.get('photoName')
    const maxWidth = searchParams.get('maxWidth') || '400'
    const maxHeight = searchParams.get('maxHeight') || '400'

    console.log('=== PHOTO API REQUEST ===')
    console.log('Photo Name:', photoName)
    console.log('Max Width:', maxWidth)
    console.log('Max Height:', maxHeight)
    console.log('Full URL:', request.url)

    if (!photoName) {
      console.error('ERROR: photoName parameter is missing')
      return NextResponse.json(
        { error: 'photoName parameter is required' },
        { status: 400 }
      )
    }

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      console.error('ERROR: Google Maps API key not configured')
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 }
      )
    }

    // Generate cache key
    const cacheKey = getPhotoCacheKey(photoName, parseInt(maxWidth), parseInt(maxHeight))

    // Use cached API call with 90-day TTL
    const imageData = await cachedApiCall(
      cacheKey,
      async () => {
        // Use the new Google Places API photo endpoint
        const photoUrl = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidth}&maxHeightPx=${maxHeight}&key=${apiKey}`
        console.log('Google API URL being called:', photoUrl)

        // Fetch the photo
        console.log('Making request to Google Places Photo API...')
        const response = await fetch(photoUrl)
        
        console.log('Google API Response Status:', response.status)
        
        if (!response.ok) {
          console.error('Google Places Photo API error:', response.statusText)
          console.error('Response status:', response.status)
          
          // Try to get more error details
          let errorText = ''
          try {
            errorText = await response.text()
            console.error('Google API Error Body:', errorText)
          } catch (e) {
            console.error('Could not read error response body')
          }
          
          throw new Error(`Photo fetch failed: ${response.statusText} - ${errorText}`)
        }

        // Get the image data and content type
        console.log('Successfully received response from Google, processing image data...')
        const data = await response.arrayBuffer()
        const contentType = response.headers.get('content-type') || 'image/jpeg'
        
        console.log('Image data size:', data.byteLength, 'bytes')
        console.log('Content type:', contentType)

        // Return both the image data and content type
        return { data, contentType }
      },
      getCacheTTL('photo'),
      ['place-photo', `photo-${photoName}`]
    )

    // Return the image with proper headers
    console.log('Returning image data to client')
    return new NextResponse(imageData.data, {
      headers: {
        'Content-Type': imageData.contentType,
        'Cache-Control': 'public, max-age=31536000', // Cache for 1 year in browser
      }
    })

  } catch (error) {
    console.error('=== PHOTO API ERROR ===')
    console.error('Photo API error:', error)
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace')
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
} 