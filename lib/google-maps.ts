import { Loader } from "@googlemaps/js-api-loader"

// Initialize Google Maps loader
export const loader = new Loader({
  apiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  version: "weekly",
  libraries: ["places", "geocoding"],
})

// Geocoding function to convert coordinates to address
// Uses server-side API route for caching benefits
export async function getAddressFromCoordinates(lat: number, lng: number): Promise<string | null> {
  try {
    // Call our server-side API route which has caching
    const response = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`)
    
    if (!response.ok) {
      console.error("Geocoding API error:", response.statusText)
      return null
    }
    
    const data = await response.json()
    return data.address || null
  } catch (error) {
    console.error("Error geocoding coordinates:", error)
    return null
  }
}

// Convert address to coordinates
export async function getCoordinatesFromAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const google = await loader.load()
    const geocoder = new google.maps.Geocoder()
    
    const response = await geocoder.geocode({
      address: address
    })
    
    if (response.results && response.results.length > 0) {
      const location = response.results[0].geometry.location
      return {
        lat: location.lat(),
        lng: location.lng()
      }
    }
    
    return null
  } catch (error) {
    console.error("Error geocoding address:", error)
    return null
  }
}

// Calculate distance between two coordinates using Haversine formula
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371 // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLng/2) * Math.sin(dLng/2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  return R * c
} 