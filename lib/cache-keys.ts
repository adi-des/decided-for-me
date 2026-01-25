/**
 * Cache key generation helpers for consistent key naming
 */

export function getAutocompleteCacheKey(params: {
  input: string
  regionCode?: string
  locationBias?: any
}): string {
  return `autocomplete:${params.input}:${params.regionCode || 'none'}:${JSON.stringify(params.locationBias || {})}`
}

export function getPlaceDetailsCacheKey(placeId: string): string {
  return `place_details:${placeId}`
}

export function getSearchCacheKey(params: {
  textQuery: string
  includedType?: string
  locationBias?: any
  openNow?: boolean
  minRating?: number
  priceLevels?: string[]
}): string {
  return `search:${params.textQuery}:${params.includedType || 'none'}:${JSON.stringify(params.locationBias || {})}:${params.openNow || false}:${params.minRating || 0}:${JSON.stringify(params.priceLevels || [])}`
}

export function getPhotoCacheKey(photoName: string, maxWidth: number, maxHeight: number): string {
  return `photo:${photoName}:${maxWidth}:${maxHeight}`
}

export function getGeocodeCacheKey(lat: number, lng: number): string {
  // Round to 4 decimal places (≈11m precision) for cache key
  const roundedLat = lat.toFixed(4)
  const roundedLng = lng.toFixed(4)
  return `geocode:${roundedLat}:${roundedLng}`
}
