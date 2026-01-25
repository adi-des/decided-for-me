import { getCoordinatesFromAddress, calculateDistance } from './google-maps'

// Helper function to convert Google Places API price level strings to numbers
function convertPriceLevelToNumber(priceLevel: string | undefined): number | undefined {
  if (!priceLevel) return undefined
  
  const priceLevelMap: { [key: string]: number } = {
    'PRICE_LEVEL_FREE': 0,
    'PRICE_LEVEL_INEXPENSIVE': 1,
    'PRICE_LEVEL_MODERATE': 2,
    'PRICE_LEVEL_EXPENSIVE': 3,
    'PRICE_LEVEL_VERY_EXPENSIVE': 4
  }
  
  return priceLevelMap[priceLevel]
}

// Helper function to derive cuisine type from place types
function deriveCuisineFromTypes(types: string[]): string {
  const cuisineMap: { [key: string]: string } = {
    'chinese_restaurant': 'Chinese',
    'japanese_restaurant': 'Japanese',
    'korean_restaurant': 'Korean',
    'thai_restaurant': 'Thai',
    'vietnamese_restaurant': 'Vietnamese',
    'indian_restaurant': 'Indian',
    'italian_restaurant': 'Italian',
    'french_restaurant': 'French',
    'mexican_restaurant': 'Mexican',
    'american_restaurant': 'American',
    'pizza_restaurant': 'Pizza',
    'hamburger_restaurant': 'Burgers',
    'steak_house': 'Steakhouse',
    'seafood_restaurant': 'Seafood',
    'vegetarian_restaurant': 'Vegetarian',
    'bakery': 'Bakery',
    'cafe': 'Cafe',
    'bar': 'Bar',
    'restaurant': 'Restaurant'
  }
  
  for (const type of types) {
    if (cuisineMap[type]) {
      return cuisineMap[type]
    }
  }
  
  return 'Restaurant'
}

// Restaurant type based on the new Google Places API response
export interface Restaurant {
  id: string
  placeId: string
  name: string
  address: string
  rating: number
  reviewCount: number
  cuisine: string
  priceLevel?: number
  priceRange: number[]
  photos: Array<{
    name: string
    widthPx: number
    heightPx: number
    photoUri?: string
  }>
  reviews: Array<{
    name: string
    rating: number
    text: {
      text: string
      languageCode: string
    }
    authorAttribution: {
      displayName: string
      photoUri: string
    }
    relativePublishTimeDescription: string
  }>
  phone?: string
  phoneNumber?: string
  website?: string
  hours?: string
  openingHours?: {
    openNow: boolean
    weekdayDescriptions: string[]
  }
  types: string[]
  location: {
    lat: number
    lng: number
  }
  distance?: number
}

export interface FetchRestaurantsParams {
  query: string
  userLocation?: {
    lat: number
    lng: number
  }
  radius?: number
  cuisine?: string
  priceLevel?: string | number[]
  rating?: number
  openNow?: boolean
}

/**
 * Generate a consistent cache key from search parameters for localStorage
 */
function generateSearchCacheKey(params: FetchRestaurantsParams): string {
  // Normalize parameters for consistent cache keys
  const normalizedParams = {
    query: params.query.toLowerCase().trim(),
    lat: params.userLocation?.lat?.toFixed(4) || 'none',
    lng: params.userLocation?.lng?.toFixed(4) || 'none',
    radius: params.radius || 'none',
    cuisine: params.cuisine || 'all',
    priceLevel: Array.isArray(params.priceLevel) 
      ? params.priceLevel.sort().join(',') 
      : (params.priceLevel || 'all'),
    rating: params.rating || 0,
    openNow: params.openNow || false
  }
  
  // Create a hash-like key from normalized parameters
  // Use btoa for browser-compatible base64 encoding
  const keyString = JSON.stringify(normalizedParams)
  const base64Key = typeof window !== 'undefined' 
    ? btoa(keyString) 
    : Buffer.from(keyString).toString('base64')
  return `restaurant_search:${base64Key}`
}

export async function fetchRestaurants(params: FetchRestaurantsParams): Promise<Restaurant[]> {
  // Check localStorage cache first (24-hour TTL)
  const cacheKey = generateSearchCacheKey(params)
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
  
  if (typeof window !== 'undefined') {
    try {
      const cachedData = localStorage.getItem(cacheKey)
      if (cachedData) {
        const parsed = JSON.parse(cachedData)
        const { data, expiry, searchParams } = parsed
        
        // Check if cache is still valid
        if (expiry && Date.now() < expiry) {
          console.log('Using cached restaurant search results', { cacheKey, searchParams })
          return data as Restaurant[]
        } else {
          // Cache expired, remove it
          localStorage.removeItem(cacheKey)
        }
      }
    } catch (error) {
      // localStorage might be disabled, full, or corrupted - continue to API call
      console.warn('Failed to read from localStorage cache, continuing with API call:', error)
    }
  }

  try {
    // Modify the text query based on cuisine preference
    let textQuery = params.query
    if (params.cuisine && params.cuisine !== 'all') {
      if (params.cuisine === 'asian') {
        textQuery = `Asian restaurants in ${params.query.replace('restaurants in ', '')}`
      } else if (params.cuisine === 'western') {
        textQuery = `Western European restaurants in ${params.query.replace('restaurants in ', '')}`
      }
    }

    // Build the search request using Google Places API's built-in filtering
    const searchRequest: any = {
      textQuery: textQuery,
      maxResultCount: 20,
      includedType: 'restaurant', // Fixed: singular not plural
      locationBias: params.userLocation ? {
        circle: {
          center: {
            latitude: params.userLocation.lat,
            longitude: params.userLocation.lng
          },
          radius: params.radius || 10000
        }
      } : undefined
    }

    // Use API's built-in price level filtering
    if (params.priceLevel && params.priceLevel !== 'all') {
      if (Array.isArray(params.priceLevel)) {
        const priceLevelMap: { [key: number]: string } = {
          1: 'PRICE_LEVEL_INEXPENSIVE',
          2: 'PRICE_LEVEL_MODERATE', 
          3: 'PRICE_LEVEL_EXPENSIVE',
          4: 'PRICE_LEVEL_VERY_EXPENSIVE'
        }
        searchRequest.priceLevels = params.priceLevel.map(level => priceLevelMap[level]).filter(Boolean)
      } else {
        const priceLevelMap: { [key: string]: string } = {
          '1': 'PRICE_LEVEL_INEXPENSIVE',
          '2': 'PRICE_LEVEL_MODERATE',
          '3': 'PRICE_LEVEL_EXPENSIVE', 
          '4': 'PRICE_LEVEL_VERY_EXPENSIVE'
        }
        searchRequest.priceLevels = [priceLevelMap[params.priceLevel]].filter(Boolean)
      }
    }

    // Use API's built-in rating filtering
    if (params.rating && params.rating > 0) {
      searchRequest.minRating = params.rating
    }

    // Use API's built-in open now filtering
    if (params.openNow) {
      searchRequest.openNow = params.openNow
    }

    console.log('Making request to Places API with simplified filtering:', searchRequest)

    // Call the new Google Places API via our server endpoint
    const response = await fetch('/api/places/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(searchRequest)
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(`Places API request failed: ${errorData.error || response.statusText}`)
    }

    const data = await response.json()
    console.log('Places API response:', data)
    console.log('Places array:', data.places)
    console.log('First place structure:', data.places?.[0])

    if (!data.places || !Array.isArray(data.places)) {
      console.warn('No places found in response')
      return []
    }

    console.log(`Found ${data.places.length} places from API`)

    // Process the results - no client-side filtering needed since API handles it
    const restaurants: Restaurant[] = data.places
      .map((place: any, index: number) => {
        console.log(`Processing place ${index}:`, {
          name: place.name,
          displayName: place.displayName,
          types: place.types,
          rating: place.rating,
          location: place.location,
          rawPriceLevel: place.priceLevel,
          photosCount: place.photos?.length || 0,
          photosData: place.photos
        })

        // Enhanced photo data logging
        if (place.photos && place.photos.length > 0) {
          const photosToUse = place.photos.slice(0, 4) // Reduced to 4 for cost optimization
          console.log(`Photos for ${place.displayName?.text}: ${place.photos.length} available, using ${photosToUse.length}`)
          photosToUse.forEach((photo: any, photoIndex: number) => {
            console.log(`  Photo ${photoIndex}:`, {
              name: photo.name,
              widthPx: photo.widthPx,
              heightPx: photo.heightPx,
              hasPhotoUri: !!photo.photoUri
            })
          })
        } else {
          console.log(`No photos available for ${place.displayName?.text}`)
        }

        // Calculate distance from user location if provided
        let distance
        if (params.userLocation && place.location) {
          distance = calculateDistance(
            params.userLocation.lat,
            params.userLocation.lng,
            place.location.latitude,
            place.location.longitude
          )
        }

        // Derive cuisine from place types
        const cuisine = deriveCuisineFromTypes(place.types || [])
        
        // Convert price level from string to number
        const numericPriceLevel = convertPriceLevelToNumber(place.priceLevel)
        console.log(`Converted price level for ${place.displayName?.text}: ${place.priceLevel} -> ${numericPriceLevel}`)
        
        // Generate price range array from numeric price level
        const priceRange = numericPriceLevel ? Array.from({length: numericPriceLevel}, (_, i) => i + 1) : [1, 2]
        
        // Format opening hours
        const hours = place.regularOpeningHours?.weekdayDescriptions?.[0] || 'Hours not available'
        
        // Extract place ID from the place name (format: places/PLACE_ID)
        const placeId = place.name ? place.name.replace('places/', '') : place.id

        const restaurant = {
          id: placeId,
          placeId: placeId,
          name: place.displayName?.text || 'Unknown',
          address: place.formattedAddress || place.shortFormattedAddress || 'Address not available',
          rating: place.rating || 0,
          reviewCount: place.userRatingCount || 0,
          cuisine,
          priceLevel: numericPriceLevel,
          priceRange,
          photos: (place.photos || []).slice(0, 4).map((photo: any) => ({
            name: photo.name,
            widthPx: photo.widthPx,
            heightPx: photo.heightPx,
            photoUri: photo.photoUri // Preserve photoUri if available
          })), // Limit to 4 photos and preserve photoUri for cost optimization
          reviews: place.reviews || [],
          phone: place.nationalPhoneNumber || place.internationalPhoneNumber,
          phoneNumber: place.nationalPhoneNumber || place.internationalPhoneNumber,
          website: place.websiteUri,
          hours,
          openingHours: place.regularOpeningHours,
          types: place.types || [],
          location: {
            lat: place.location?.latitude || 0,
            lng: place.location?.longitude || 0
          },
          distance
        }

        console.log(`Created restaurant ${index}:`, restaurant)
        return restaurant
      })
      .sort((a: Restaurant, b: Restaurant) => {
        // Sort by distance, then by rating
        if (a.distance && b.distance) {
          if (a.distance !== b.distance) {
            return a.distance - b.distance
          }
        }
        return b.rating - a.rating
      })

    console.log(`Processed ${restaurants.length} restaurants (no client-side filtering needed)`)
    
    // Cache the results in localStorage (24-hour TTL)
    if (typeof window !== 'undefined') {
      try {
        const cacheData = {
          data: restaurants,
          expiry: Date.now() + CACHE_TTL_MS,
          searchParams: params // Store for debugging
        }
        localStorage.setItem(cacheKey, JSON.stringify(cacheData))
        console.log('Cached restaurant search results', { cacheKey, restaurantCount: restaurants.length })
      } catch (error) {
        // localStorage might be full or disabled - log but don't fail
        console.warn('Failed to cache restaurant search results in localStorage:', error)
      }
    }
    
    return restaurants
  } catch (error) {
    console.error('Error fetching restaurants:', error)
    throw error
  }
}

// Generate URL for place photo using new Places API
export function generatePlacePhotoUrl(photoName: string, maxWidth: number = 400, maxHeight: number = 400): string {
  console.log('=== GENERATING PHOTO URL ===')
  console.log('Photo Name received:', photoName)
  console.log('Max Width:', maxWidth)
  console.log('Max Height:', maxHeight)
  
  const params = new URLSearchParams({
    photoName,
    maxWidth: maxWidth.toString(),
    maxHeight: maxHeight.toString()
  })
  
  const finalUrl = `/api/places/photo?${params.toString()}`
  console.log('Generated photo URL:', finalUrl)
  console.log('URL params:', Object.fromEntries(params.entries()))
  
  return finalUrl
} 