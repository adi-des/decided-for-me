// In-memory cache for API responses
interface CacheEntry<T> {
  data: T
  expiry: number
}

const cache = new Map<string, CacheEntry<any>>()
const pendingRequests = new Map<string, Promise<any>>()

// Upper bound so a flood of distinct requests cannot grow memory without limit.
const MAX_CACHE_ENTRIES = 1000

function setCacheEntry<T>(key: string, entry: CacheEntry<T>) {
  cache.delete(key) // re-insert so the newest entries sit at the end
  cache.set(key, entry)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

// Clean up expired cache entries periodically
if (typeof global !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of cache.entries()) {
      if (entry.expiry < now) {
        cache.delete(key)
      }
    }
  }, 60 * 1000) // Clean up every minute
}

/**
 * Generate a cache key from request parameters
 */
export function generateCacheKey(prefix: string, params: Record<string, any>): string {
  // Sort keys to ensure consistent cache keys
  const sortedParams = Object.keys(params)
    .sort()
    .reduce((acc, key) => {
      if (params[key] !== undefined && params[key] !== null) {
        acc[key] = params[key]
      }
      return acc
    }, {} as Record<string, any>)
  
  const paramsString = JSON.stringify(sortedParams)
  return `${prefix}:${Buffer.from(paramsString).toString('base64')}`
}

/**
 * Get cache TTL in milliseconds based on cache type
 */
export function getCacheTTL(type: 'autocomplete' | 'details' | 'search' | 'photo' | 'geocode', params?: any): number {
  const ttlSeconds = (() => {
    switch (type) {
      case 'autocomplete':
        return 24 * 60 * 60 // 24 hours
      case 'details':
        return 7 * 24 * 60 * 60 // 7 days
      case 'search':
        // Shorter TTL for "openNow" queries since they're time-sensitive
        if (params?.openNow) {
          return 15 * 60 // 15 minutes
        }
        return 60 * 60 // 1 hour
      case 'photo':
        // We cache Google's photo URL, which is short-lived, not the image.
        return 30 * 60 // 30 minutes
      case 'geocode':
        return 30 * 24 * 60 * 60 // 30 days
      default:
        return 60 * 60 // 1 hour default
    }
  })()
  return ttlSeconds * 1000 // Convert to milliseconds
}

/**
 * Cached API call with request deduplication
 * Prevents multiple identical concurrent requests and caches responses
 */
export async function cachedApiCall<T>(
  cacheKey: string,
  apiCall: () => Promise<T>,
  ttlMs: number,
  tags?: string[]
): Promise<T> {
  // Check cache first
  const cached = cache.get(cacheKey)
  if (cached && cached.expiry > Date.now()) {
    console.log(`[Cache] Cache hit for key: ${cacheKey}`)
    return cached.data as T
  }

  // Check if there's already a pending request for this key (deduplication)
  const pendingRequest = pendingRequests.get(cacheKey)
  if (pendingRequest) {
    console.log(`[Cache] Deduplicating request for key: ${cacheKey}`)
    return pendingRequest
  }

  // Make the API call
  console.log(`[Cache] Cache miss for key: ${cacheKey}, calling API`)
  const requestPromise = apiCall().then((result) => {
    // Cache the result
    setCacheEntry(cacheKey, {
      data: result,
      expiry: Date.now() + ttlMs
    })
    return result
  }).finally(() => {
    // Clean up pending request
    pendingRequests.delete(cacheKey)
  })

  // Track the pending request
  pendingRequests.set(cacheKey, requestPromise)

  return requestPromise
}

/**
 * Simple in-memory cache for client-side use (sessionStorage wrapper)
 */
export const clientCache = {
  get: (key: string): any | null => {
    if (typeof window === 'undefined') return null
    try {
      const item = sessionStorage.getItem(`cache_${key}`)
      if (!item) return null
      const { value, expiry } = JSON.parse(item)
      if (Date.now() > expiry) {
        sessionStorage.removeItem(`cache_${key}`)
        return null
      }
      return value
    } catch {
      return null
    }
  },

  set: (key: string, value: any, ttlSeconds: number = 3600): void => {
    if (typeof window === 'undefined') return
    try {
      const expiry = Date.now() + ttlSeconds * 1000
      sessionStorage.setItem(`cache_${key}`, JSON.stringify({ value, expiry }))
    } catch (e) {
      // sessionStorage might be full or unavailable
      console.warn('Failed to set client cache:', e)
    }
  },

  clear: (key: string): void => {
    if (typeof window === 'undefined') return
    try {
      sessionStorage.removeItem(`cache_${key}`)
    } catch {
      // Ignore errors
    }
  },
}
