import { Loader } from "@googlemaps/js-api-loader"

// Check if API key is valid
const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ""
const isValidApiKey = apiKey && apiKey !== "your_google_maps_api_key_here"

// Initialize the Google Maps loader with error handling
export const loader = new Loader({
  apiKey,
  version: "weekly",
  libraries: ["places"],
  // Add retry options and better error handling
  retries: 3,
  language: "en",
})

// Type for Google Maps place result
export interface GooglePlaceResult {
  name: string
  formatted_address: string
  geometry: {
    location: {
      lat: number
      lng: number
    }
  }
}

// Keep track of initialization state
let googleMapsInitialized = false;
let googleMapsInitPromise: Promise<typeof google> | null = null;

// Function to check if Google Maps is already loaded
function isGoogleMapsLoaded(): boolean {
  return typeof window !== 'undefined' && 
         window.google !== undefined && 
         window.google.maps !== undefined;
}

// Function to initialize Google Maps
export async function initGoogleMaps(): Promise<typeof google> {
  // If Google Maps is already loaded in the window, use it
  if (isGoogleMapsLoaded()) {
    googleMapsInitialized = true;
    return window.google;
  }
  
  // If we already have an initialization promise in progress, return it
  if (googleMapsInitPromise) {
    return googleMapsInitPromise;
  }
  
  // If already initialized, return the google object
  if (googleMapsInitialized && window.google) {
    return window.google;
  }
  
  if (!isValidApiKey) {
    console.warn("Google Maps API key is not set or is invalid. Please set a valid API key in .env.local")
    return Promise.reject(new Error("Invalid Google Maps API key"));
  }
  
  // Create a new initialization promise
  googleMapsInitPromise = new Promise<typeof google>((resolve, reject) => {
    // Use setTimeout to prevent blocking the UI thread
    setTimeout(() => {
      try {
        // Check again if Google Maps was loaded by another component
        if (isGoogleMapsLoaded()) {
          googleMapsInitialized = true;
          googleMapsInitPromise = null;
          resolve(window.google);
          return;
        }
        
        // Set a global flag to prevent multiple script loads
        if (typeof window !== 'undefined') {
          (window as any).googleMapsLoaded = true;
        }
        
        loader.load()
          .then((google) => {
            googleMapsInitialized = true;
            googleMapsInitPromise = null;
            resolve(google);
          })
          .catch((error) => {
            googleMapsInitPromise = null;
            // Clear the global flag if loading failed
            if (typeof window !== 'undefined') {
              (window as any).googleMapsLoaded = false;
            }
            
            console.error("Error loading Google Maps:", error);
            
            // Provide more specific error messages based on the error
            if (error instanceof Error) {
              if (error.message.includes("API key")) {
                console.error("Google Maps API key is invalid or has restrictions. Check your API key configuration.");
              } else if (error.message.includes("billing")) {
                console.error("Google Maps billing issue. Make sure billing is enabled on your Google Cloud account.");
              } else if (error.message.includes("network")) {
                console.error("Network error loading Google Maps. Check your internet connection.");
              }
            }
            
            reject(error);
          });
      } catch (error) {
        googleMapsInitPromise = null;
        // Clear the global flag if loading failed
        if (typeof window !== 'undefined') {
          (window as any).googleMapsLoaded = false;
        }
        
        reject(error);
      }
    }, 0);
  });
  
  return googleMapsInitPromise;
}

// Function to get place details from address
export async function getPlaceFromAddress(address: string): Promise<GooglePlaceResult | null> {
  if (!isValidApiKey) {
    console.warn("Google Maps API key is not set. Geocoding will not work.")
    return null
  }
  
  try {
    const google = await initGoogleMaps()
    const geocoder = new google.maps.Geocoder()
    const result = await geocoder.geocode({ address })
    if (result.results.length > 0) {
      return {
        name: result.results[0].formatted_address, // Use formatted_address as name since Geocoder doesn't return a name
        formatted_address: result.results[0].formatted_address,
        geometry: {
          location: {
            lat: result.results[0].geometry.location.lat(),
            lng: result.results[0].geometry.location.lng()
          }
        }
      }
    }
    return null
  } catch (error) {
    console.error("Error geocoding address:", error)
    return null
  }
}

// Function to get address from coordinates
export async function getAddressFromCoordinates(lat: number, lng: number): Promise<string | null> {
  if (!isValidApiKey) {
    console.warn("Google Maps API key is not set. Reverse geocoding will not work.")
    return null
  }
  
  try {
    const google = await initGoogleMaps()
    const geocoder = new google.maps.Geocoder()
    const result = await geocoder.geocode({
      location: { lat, lng },
    })
    
    if (result.results.length > 0) {
      return result.results[0].formatted_address
    }
    return null
  } catch (error) {
    console.error("Error reverse geocoding coordinates:", error)
    return null
  }
}

// Interface for restaurant search parameters
export interface RestaurantSearchParams {
  location: { lat: number; lng: number }
  maxDistance: number // in kilometers
  minRating: number
  priceRange: number[] // array of price levels (1-4)
  foodType: string
}

// Interface for restaurant search results
export interface PlaceResult {
  id: string
  place_id?: string
  name: string
  formatted_address: string
  rating: number
  user_ratings_total: number
  price_level: number
  geometry: {
    location: google.maps.LatLng
  }
  photos?: google.maps.places.PlacePhoto[]
  opening_hours?: {
    isOpen: () => boolean
    weekday_text?: string[]
  }
  formatted_phone_number?: string
  website?: string
  types?: string[]
}

// Define cuisine types for filtering
const ASIAN_CUISINES = [
  'chinese_restaurant',
  'japanese_restaurant',
  'thai_restaurant',
  'vietnamese_restaurant',
  'korean_restaurant',
  'asian_restaurant',
  'sushi_restaurant',
  'indian_restaurant',
  'malaysian_restaurant',
  'indonesian_restaurant'
]

const WESTERN_CUISINES = [
  'italian_restaurant',
  'french_restaurant',
  'american_restaurant',
  'steakhouse',
  'pizza_restaurant',
  'mediterranean_restaurant',
  'mexican_restaurant',
  'german_restaurant',
  'spanish_restaurant',
  'greek_restaurant'
]

// Calculate distance between two points using the Haversine formula
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371 // Earth's radius in kilometers
  const lat1Rad = (lat1 * Math.PI) / 180
  const lat2Rad = (lat2 * Math.PI) / 180
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * 
    Math.sin(dLon/2) * Math.sin(dLon/2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  return R * c // Distance in kilometers
}

// Function to search for restaurants
export async function searchRestaurants(params: RestaurantSearchParams): Promise<PlaceResult[]> {
  try {
    const google = await loader.load()
    
    // Create Places service
    const service = new google.maps.places.PlacesService(document.createElement('div'))
    // Define search parameters based on food type
    let searchParams: { type: string, keyword: string }[] = []
    
    if (params.foodType === "any") {
      searchParams = [
        { type: 'restaurant', keyword: 'restaurant' },
        { type: 'restaurant', keyword: 'dining' },
        { type: 'restaurant', keyword: 'cafe' }
      ]
    } else if (params.foodType === "asian") {
      searchParams = ASIAN_CUISINES.map(cuisine => ({
        type: 'restaurant',
        keyword: 'restaurant'
      }))
    } else if (params.foodType === "western") {
      searchParams = WESTERN_CUISINES.map(cuisine => ({
        type: 'food',
        keyword: cuisine
      }))
    }

    // Make multiple search requests in parallel
    const searchPromises = searchParams.map(searchParam => 
      new Promise<google.maps.places.PlaceResult[]>((resolve, reject) => {
        const rankingMethods = [
          {
            rankBy: google.maps.places.RankBy.PROMINENCE,
            radius: params.maxDistance * 1000
          },
          {
            rankBy: google.maps.places.RankBy.DISTANCE
          }
        ]

        // Randomly choose a ranking method
        const randomRanking = rankingMethods[Math.floor(Math.random() * rankingMethods.length)]
        const request: google.maps.places.PlaceSearchRequest = {
          location: new google.maps.LatLng(params.location.lat, params.location.lng),
          type: searchParam.type,
          ...randomRanking,
          keyword: searchParam.keyword
        }
        
        service.nearbySearch(request, (results, status) => {
          if (status === google.maps.places.PlacesServiceStatus.OK && results) {
            resolve(results)
          } else {
            reject(new Error(`Places search failed: ${status}`))
          }
        })
      })
    )

    // Wait for all search requests to complete
    const allResults = await Promise.all(searchPromises)
    
    // Combine and deduplicate results
    const uniqueResults = new Map<string, google.maps.places.PlaceResult>()
    allResults.flat().forEach(place => {
      if (place.place_id && !uniqueResults.has(place.place_id)) {
        uniqueResults.set(place.place_id, place)
      }
    })

    // Convert to array and limit to 60 results
    const limitedResults = Array.from(uniqueResults.values()).slice(0, 600)

    // Get detailed information for each place
    const detailedResults = await Promise.all(
      limitedResults
        .filter(place => {
          if (!place.geometry?.location) return false
          const distance = calculateDistance(
            params.location.lat,
            params.location.lng,
            place.geometry.location.lat(),
            place.geometry.location.lng()
          )
          return distance <= params.maxDistance
        })
        .map(place => 
          new Promise<PlaceResult>((resolvePlace, rejectPlace) => {
            if (!place.place_id) {
              rejectPlace(new Error('Place has no ID'))
              return
            }

            const detailsRequest: google.maps.places.PlaceDetailsRequest = {
              placeId: place.place_id,
              fields: [
                'name',
                'formatted_address',
                'rating',
                'user_ratings_total',
                'price_level',
                'geometry',
                'photos',
                'opening_hours',
                'formatted_phone_number',
                'website',
                'types'
              ]
            }

            service.getDetails(
              detailsRequest,
              (detailedPlace: google.maps.places.PlaceResult | null, detailStatus: google.maps.places.PlacesServiceStatus) => {
                if (detailStatus === google.maps.places.PlacesServiceStatus.OK && detailedPlace && detailedPlace.geometry?.location) {
                  const placeResult: PlaceResult = {
                    id: place.place_id!,
                    place_id: place.place_id,
                    name: detailedPlace.name || '',
                    formatted_address: detailedPlace.formatted_address || '',
                    rating: detailedPlace.rating || 0,
                    user_ratings_total: detailedPlace.user_ratings_total || 0,
                    price_level: detailedPlace.price_level || 1,
                    geometry: {
                      location: detailedPlace.geometry.location
                    },
                    photos: detailedPlace.photos,
                    opening_hours: detailedPlace.opening_hours ? {
                      isOpen: () => detailedPlace.opening_hours?.isOpen() || false,
                      weekday_text: detailedPlace.opening_hours?.weekday_text
                    } : undefined,
                    formatted_phone_number: detailedPlace.formatted_phone_number,
                    website: detailedPlace.website,
                    types: detailedPlace.types
                  }
                  resolvePlace(placeResult)
                } else {
                  rejectPlace(new Error(`Failed to get details for place: ${detailStatus}`))
                }
              }
            )
          })
        )
    )

    // Filter results based on criteria
    const filteredResults = detailedResults.filter(place => {
      if (!place.geometry?.location) return false

      // Calculate distance
      const distance = calculateDistance(
        params.location.lat,
        params.location.lng,
        place.geometry.location.lat(),
        place.geometry.location.lng()
      )

      // Check if place meets all criteria
      const meetsBasicCriteria = (
        // Check rating
        (place.rating >= params.minRating) &&
        // Check price level
        (place.price_level !== undefined && params.priceRange.includes(place.price_level)) &&
        // Double check distance
        (distance <= params.maxDistance)
      )

      // Additional food type filtering
      if (params.foodType === "any") {
        return meetsBasicCriteria
      }

      const placeTypes = place.types || []
      if (params.foodType === "asian") {
        return meetsBasicCriteria && placeTypes.some(type => ASIAN_CUISINES.includes(type))
      }
      if (params.foodType === "western") {
        return meetsBasicCriteria && placeTypes.some(type => WESTERN_CUISINES.includes(type))
      }

      return meetsBasicCriteria
    })

    return filteredResults
  } catch (error) {
    console.error('Error in searchRestaurants:', error)
    throw error
  }
} 