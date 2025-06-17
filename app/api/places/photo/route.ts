import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const photoName = searchParams.get('photoName')
    const maxWidth = searchParams.get('maxWidth') || '400'
    const maxHeight = searchParams.get('maxHeight') || '400'

    console.log('Photo API request received:', { photoName, maxWidth, maxHeight });

    if (!photoName) {
      console.error('Photo API: Missing photoName parameter');
      return NextResponse.json(
        { error: 'photoName parameter is required' },
        { status: 400 }
      )
    }

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey) {
      console.error('Photo API: Google Maps API key not configured');
      return NextResponse.json(
        { error: 'Google Maps API key not configured' },
        { status: 500 }
      )
    }

    // Use the exact URL format from Google documentation
    const photoUrl = `https://places.googleapis.com/v1/${photoName}/media?maxHeightPx=${maxHeight}&maxWidthPx=${maxWidth}&key=${apiKey}`
    console.log('Fetching photo from Google Places API:', photoUrl);

    // Fetch the photo with proper headers as recommended by Google
    const response = await fetch(photoUrl, {
      method: 'GET',
      headers: {
        'Accept': 'image/*',
        'User-Agent': 'RestaurantRandomizer/1.0',
      }
    })
    
    console.log('Google API response status:', response.status);
    console.log('Google API response headers:', Object.fromEntries(response.headers.entries()));
    
    if (!response.ok) {
      // Handle specific error cases mentioned in documentation
      if (response.status === 404) {
        console.error('Photo name expired or invalid:', photoName);
        return NextResponse.json(
          { error: 'Photo name expired or invalid. Please refresh the restaurant data.' },
          { status: 404 }
        )
      } else if (response.status === 429) {
        console.error('Rate limit exceeded - too many photo requests');
        return NextResponse.json(
          { error: 'Rate limit exceeded. Please try again in a moment.' },
          { status: 429 }
        )
      } else if (response.status === 403) {
        console.error('Quota exceeded or API key invalid');
        return NextResponse.json(
          { error: 'API quota exceeded or invalid API key' },
          { status: 403 }
        )
      } else {
        console.error('Google Places Photo API error:', {
          status: response.status,
          statusText: response.statusText,
          url: photoUrl
        });
        return NextResponse.json(
          { error: `Photo fetch failed: ${response.status} ${response.statusText}` },
          { status: response.status }
        )
      }
    }

    // Get content type from Google's response
    const contentType = response.headers.get('content-type') || 'image/jpeg'
    const contentLength = response.headers.get('content-length')
    
    console.log('Successfully received image:', {
      contentType,
      contentLength,
      status: response.status
    });

    // Verify we actually got image data
    if (!contentType.startsWith('image/')) {
      console.error('Response is not an image:', contentType);
      return NextResponse.json(
        { error: 'Invalid response - not an image' },
        { status: 500 }
      )
    }

    // Stream the image data directly
    const imageStream = response.body
    
    if (!imageStream) {
      console.error('No image stream received from Google API');
      return NextResponse.json(
        { error: 'No image data received' },
        { status: 500 }
      )
    }

    // Create response with proper headers for image serving
    const headers = new Headers({
        'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600, immutable', // Shorter cache due to name expiration
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Content-Type',
    })

    // Add content length if available
    if (contentLength) {
      headers.set('Content-Length', contentLength)
    }

    console.log('Streaming image successfully');

    // Return the streamed response
    return new NextResponse(imageStream, {
      status: 200,
      headers
    })

  } catch (error) {
    console.error('Photo API error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
} 