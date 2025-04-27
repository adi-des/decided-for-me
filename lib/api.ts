// This is a mock API for demonstration purposes
// This app is currently using Places API (Legacy). Would need to change the new API soon.

import { searchRestaurants, type PlaceResult } from "./google-maps"

export interface Restaurant {
  id: string
  name: string
  cuisine: string
  address: string
  lat: number
  lng: number
  rating: number
  reviewCount: number
  priceRange: number[]
  distance: number
  hours: string
  phone: string
  website?: string
  description: string
  placeId: string // Add this to create Google Maps link
  photos?: google.maps.places.PlacePhoto[] // Add photos field
}

interface FetchRestaurantsParams {
  location: string
  maxDistance: number
  minRating: number
  priceRange: number[]
  userLocation: { lat: number; lng: number }
  foodType: "any" | "asian" | "western"
}

// Convert Google Places result to our Restaurant interface
function convertPlaceToRestaurant(
  place: PlaceResult,
  userLat: number,
  userLng: number
): Restaurant {
  // Calculate distance using the Haversine formula
  const R = 6371 // Earth's radius in kilometers
  const lat1Rad = (userLat * Math.PI) / 180
  const lat2Rad = (place.geometry.location.lat() * Math.PI) / 180
  const dLat = ((place.geometry.location.lat() - userLat) * Math.PI) / 180
  const dLon = ((place.geometry.location.lng() - userLng) * Math.PI) / 180
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * 
    Math.sin(dLon/2) * Math.sin(dLon/2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  const distance = R * c // Distance in kilometers

  // Convert price level to array format
  const priceRange = place.price_level ? [place.price_level] : [1]

  // Get the first cuisine type from place types
  const cuisine = place.types?.find(type => 
    !['restaurant', 'food'].includes(type)
  ) || 'Restaurant'

  // Format cuisine string
  const formattedCuisine = cuisine
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')

  // Format opening hours
  const hours = place.opening_hours?.weekday_text?.[0] || 'Hours not available'

  return {
    id: place.id,
    placeId: place.place_id || place.id, // Use place_id for Google Maps link
    name: place.name,
    cuisine: formattedCuisine,
    address: place.formatted_address,
    lat: place.geometry.location.lat(),
    lng: place.geometry.location.lng(),
    rating: place.rating,
    reviewCount: place.user_ratings_total,
    priceRange,
    distance: distance, 
    hours,
    phone: place.formatted_phone_number || 'Phone not available',
    website: place.website,
    description: `${formattedCuisine} restaurant located in ${place.formatted_address}`,
    photos: place.photos // Add photos to the returned object
  }
}

export async function fetchRestaurants(params: FetchRestaurantsParams): Promise<Restaurant[]> {
  try {
    const places = await searchRestaurants({
      location: params.userLocation,
      maxDistance: params.maxDistance,
      minRating: params.minRating,
      priceRange: params.priceRange,
      foodType: params.foodType
    })

    return places.map(place => 
      convertPlaceToRestaurant(place, params.userLocation.lat, params.userLocation.lng)
    )
  } catch (error) {
    console.error('Error fetching restaurants:', error)
    throw error
  }
}

