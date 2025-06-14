import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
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
      
      return NextResponse.json(
        { error: `Google Places Details API error: ${response.statusText} - ${errorText}` },
        { status: response.status }
      )
    }

    const data = await response.json()
    console.log('Google Places Details API success for place:', data.displayName?.text || placeId)
    return NextResponse.json(data)

  } catch (error) {
    console.error('Places details API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
} 