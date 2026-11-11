// Browser-side helpers. Google is only ever called from our /api routes, which
// hold the API key on the server; nothing here may read a Google key.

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