"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { Input } from "@/components/ui/input"
import { MapPin, Loader2, X } from "lucide-react"
import { cn } from "@/lib/utils"

interface Suggestion {
  placePrediction: {
    place: string // place ID
    placeId: string
    text: {
      text: string
      matches: Array<{
        endOffset: number
      }>
    }
    structuredFormat: {
      mainText: {
        text: string
        matches: Array<{
          endOffset: number
        }>
      }
      secondaryText: {
        text: string
      }
    }
  }
}

interface AutocompleteResponse {
  suggestions: Suggestion[]
}

interface GooglePlacesInputProps {
  value: string
  onChange: (value: string) => void
  onPlaceSelect?: (place: { lat: number; lng: number; address: string; placeId: string }) => void
  placeholder?: string
  className?: string
}

export default function GooglePlacesInput({
  value,
  onChange,
  onPlaceSelect,
  placeholder = "Enter address or city",
  className,
}: GooglePlacesInputProps) {
  const [inputValue, setInputValue] = useState(value)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [sessionToken, setSessionToken] = useState<string>('')
  const [userCountry, setUserCountry] = useState<string | null>(null)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)
  
  const inputRef = useRef<HTMLInputElement>(null)
  const suggestionsRef = useRef<HTMLDivElement>(null)
  const debounceTimeoutRef = useRef<NodeJS.Timeout>()

  // Generate a session token for billing optimization
  useEffect(() => {
    const token = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    setSessionToken(token)
  }, [])

  // Detect user's country and location on component mount
  useEffect(() => {
    const detectUserLocation = async () => {
      try {
        // First try to get precise location via geolocation
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const userPos = {
                lat: position.coords.latitude,
                lng: position.coords.longitude
              }
              setUserLocation(userPos)
              console.log('User location detected via GPS:', userPos)
            },
            (error) => {
              console.log('Geolocation permission denied or failed, using IP-based location')
            },
            { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 }
          )
        }

        // Also get country via IP (as fallback and for country restriction)
        const response = await fetch('https://ipapi.co/json/')
        const data = await response.json()
        if (data.country_code) {
          setUserCountry(data.country_code.toLowerCase())
          console.log('User country detected:', data.country_code)
          
          // If we don't have GPS location, use IP-based location as fallback
          if (!userLocation && data.latitude && data.longitude) {
            setUserLocation({
              lat: data.latitude,
              lng: data.longitude
            })
            console.log('Using IP-based location as fallback:', { lat: data.latitude, lng: data.longitude })
          }
        }
      } catch (error) {
        console.error('Error detecting user location:', error)
        // Default to a common country if detection fails
        setUserCountry('us')
      }
    }

    detectUserLocation()
  }, [])

  // Sync external value with internal state
  useEffect(() => {
    if (value !== inputValue) {
      setInputValue(value)
    }
  }, [value])

  // Debounced autocomplete function with client-side caching
  const debouncedAutocomplete = useCallback(async (query: string) => {
    if (query.length < 7) {
      setSuggestions([])
      setShowSuggestions(false)
      return
    }
    
    // Check client-side cache first
    const cacheKey = `autocomplete_${query}_${userCountry || 'none'}_${userLocation ? `${userLocation.lat.toFixed(2)}_${userLocation.lng.toFixed(2)}` : 'none'}`
    const cached = typeof window !== 'undefined' ? sessionStorage.getItem(cacheKey) : null
    
    if (cached) {
      try {
        const cachedData = JSON.parse(cached)
        const { suggestions: cachedSuggestions, expiry } = cachedData
        if (Date.now() < expiry) {
          console.log('Using cached autocomplete results')
          setSuggestions(cachedSuggestions || [])
          setShowSuggestions((cachedSuggestions?.length || 0) > 0)
          setSelectedIndex(-1)
          return
        }
      } catch (e) {
        // Invalid cache, continue to API call
      }
    }
    
    setIsLoading(true)
    
    try {
      // Build request with country and location restrictions
      const requestBody: any = {
        input: query,
        sessionToken: sessionToken,
        includedPrimaryTypes: ['geocode', 'establishment'], // Include both addresses and businesses
        languageCode: 'en',
      }

      // Add country restriction if available
      if (userCountry) {
        requestBody.regionCode = userCountry.toUpperCase()
      }

      // Add location bias if available (bias toward user's current location)
      if (userLocation) {
        requestBody.locationBias = {
          circle: {
            center: {
              latitude: userLocation.lat,
              longitude: userLocation.lng
            },
            radius: 50000 // 50km radius for local bias
          }
        }
      }

      console.log('Autocomplete request with restrictions:', {
        input: query,
        regionCode: requestBody.regionCode,
        hasLocationBias: !!requestBody.locationBias
      })

      const response = await fetch('/api/places/autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      })
          
      if (!response.ok) {
        throw new Error(`Autocomplete failed: ${response.statusText}`)
          }

      const data: AutocompleteResponse = await response.json()
      
      // Cache the results in sessionStorage (1 hour TTL)
      if (typeof window !== 'undefined' && data.suggestions) {
        try {
          const cacheData = {
            suggestions: data.suggestions,
            expiry: Date.now() + (60 * 60 * 1000) // 1 hour
          }
          sessionStorage.setItem(cacheKey, JSON.stringify(cacheData))
        } catch (e) {
          // sessionStorage might be full, ignore
        }
      }
      
      setSuggestions(data.suggestions || [])
      setShowSuggestions(data.suggestions?.length > 0)
      setSelectedIndex(-1)
    } catch (error) {
      console.error('Autocomplete error:', error)
      setSuggestions([])
      setShowSuggestions(false)
    } finally {
      setIsLoading(false)
      }
  }, [sessionToken, userCountry, userLocation])

  // Handle input change with debouncing
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value
    setInputValue(newValue)
    onChange(newValue)

    // Clear existing timeout
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current)
  }
  
    // Set new timeout for debounced search (increased to 500ms for better cost optimization)
    debounceTimeoutRef.current = setTimeout(() => {
      debouncedAutocomplete(newValue)
    }, 500) // 500ms debounce
  }

  // Get place details when user selects a suggestion
  const getPlaceDetails = async (placeId: string) => {
    try {
      const response = await fetch('/api/places/details', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          placeId: placeId,
          sessionToken: sessionToken, // Use the same session token
        })
      })

      if (!response.ok) {
        throw new Error(`Place details failed: ${response.statusText}`)
      }

      const data = await response.json()
      
      if (data.location && onPlaceSelect) {
        onPlaceSelect({
          lat: data.location.latitude,
          lng: data.location.longitude,
          address: data.formattedAddress || data.displayName?.text || '',
          placeId: placeId
        })
      }
    } catch (error) {
      console.error('Error getting place details:', error)
    }
  }

  // Handle suggestion selection
  const handleSuggestionSelect = (suggestion: Suggestion) => {
    const address = suggestion.placePrediction.text.text
    setInputValue(address)
    onChange(address)
    setShowSuggestions(false)
    setSuggestions([])
    
    // Get detailed place information
    getPlaceDetails(suggestion.placePrediction.placeId)
    
    // Generate new session token for next search
    const newToken = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    setSessionToken(newToken)
  }

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        )
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1)
        break
      case 'Enter':
        e.preventDefault()
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSuggestionSelect(suggestions[selectedIndex])
        }
        break
      case 'Escape':
        setShowSuggestions(false)
        setSelectedIndex(-1)
        break
    }
  }

  // Handle clear input
  const handleClear = () => {
    setInputValue("")
    onChange("")
    setSuggestions([])
    setShowSuggestions(false)
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        !inputRef.current?.contains(event.target as Node)
      ) {
        setShowSuggestions(false)
        setSelectedIndex(-1)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])
  
  return (
    <div className="relative flex-1">
      <div className="relative">
      <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={inputValue}
        onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={userCountry ? `${placeholder} (${userCountry.toUpperCase()})` : placeholder}
          className={cn(
            "pl-10",
            inputValue && "pr-8",
            className
          )}
        autoComplete="off"
      />
        {isLoading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground animate-spin" />
        )}
        {inputValue && !isLoading && (
        <button 
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear input"
        >
          <X className="h-4 w-4" />
        </button>
      )}
        </div>

      {/* Suggestions dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <div 
          ref={suggestionsRef}
          className="absolute top-full left-0 right-0 z-50 mt-1 bg-background border border-border rounded-md shadow-lg max-h-60 overflow-y-auto"
        >
          {suggestions.map((suggestion, index) => (
            <div
              key={suggestion.placePrediction.placeId}
              className={cn(
                "px-3 py-2 cursor-pointer hover:bg-muted/50 flex items-center gap-2 border-b border-border/50 last:border-b-0",
                selectedIndex === index && "bg-muted"
              )}
              onClick={() => handleSuggestionSelect(suggestion)}
            >
              <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate">
                  {suggestion.placePrediction.structuredFormat.mainText.text}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {suggestion.placePrediction.structuredFormat?.secondaryText?.text || ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
} 