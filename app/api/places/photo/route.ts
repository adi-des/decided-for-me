import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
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

    // Use the new Google Places API photo endpoint
    const photoUrl = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidth}&maxHeightPx=${maxHeight}&key=${apiKey}`
    console.log('Google API URL being called:', photoUrl)

    // Fetch the photo and stream it back
    console.log('Making request to Google Places Photo API...')
    const response = await fetch(photoUrl)
    
    console.log('Google API Response Status:', response.status)
    console.log('Google API Response Headers:', Object.fromEntries(response.headers.entries()))
    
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
      
      return NextResponse.json(
        { error: `Photo fetch failed: ${response.statusText}`, details: errorText },
        { status: response.status }
      )
    }

    // Get the image data and content type
    console.log('Successfully received response from Google, processing image data...')
    const imageData = await response.arrayBuffer()
    const contentType = response.headers.get('content-type') || 'image/jpeg'
    
    console.log('Image data size:', imageData.byteLength, 'bytes')
    console.log('Content type:', contentType)

    // Return the image with proper headers
    console.log('Returning image data to client')
    return new NextResponse(imageData, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000', // Cache for 1 year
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