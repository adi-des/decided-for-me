"use client"

import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { MapPin, AlertCircle, X } from "lucide-react"
import { loader } from "@/lib/google-maps"

// Extend Window interface to include our callback
declare global {
  interface Window {
    initGoogleMapsCallback?: () => void;
    google: any;
    googleMapsLoaded?: boolean;
    googleMapsScriptAdded?: boolean;
  }
}

interface GooglePlacesInputProps {
  value: string
  onChange: (value: string) => void
  onPlaceSelect?: (place: { lat: number; lng: number; address: string }) => void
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
  const inputRef = useRef<HTMLInputElement>(null)
  const autocompleteRef = useRef<any>(null)
  const [inputValue, setInputValue] = useState(value)
  const [error, setError] = useState<string | null>(null)
  const [scriptStatus, setScriptStatus] = useState<"loading" | "ready" | "error">("loading")
  const [debug, setDebug] = useState<string | null>(null)
  const [autocompleteInitialized, setAutocompleteInitialized] = useState(false)
  const [userCountry, setUserCountry] = useState<string | null>(null)
  
  // Get user's country on component mount
  useEffect(() => {
    const getUserCountry = async () => {
      try {
        const response = await fetch('https://ipapi.co/json/')
        const data = await response.json()
        setUserCountry(data.country_code)
        setDebug(`User country detected: ${data.country_code}`)
      } catch (err) {
        console.error("Error detecting user country:", err)
        setDebug("Could not detect user country")
      }
    }

    getUserCountry()
  }, [])

  // Sync external value with internal state only when the external value changes
  useEffect(() => {
    if (value !== inputValue) {
      setInputValue(value)
    }
  }, [value, inputValue])

  // Initialize Google Maps and Places API
  useEffect(() => {
    const initGoogleMaps = async () => {
      try {
        const google = await loader.load()
        setScriptStatus("ready")
        setDebug("Google Maps API loaded successfully")
      } catch (err) {
        console.error("Error loading Google Maps:", err)
        setScriptStatus("error")
        setError("Failed to load Google Maps API. You can still enter an address manually.")
        setDebug(`Error: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    initGoogleMaps()

    return () => {
      // Cleanup
      if (window.google?.maps && autocompleteRef.current) {
        window.google.maps.event.clearInstanceListeners(autocompleteRef.current)
        autocompleteRef.current = null
      }
    }
  }, [])

  // Initialize autocomplete when input length reaches 8 characters
  useEffect(() => {
    if (scriptStatus === "ready" && inputRef.current && inputValue.length >= 8 && !autocompleteInitialized) {
      initializeAutocomplete(window.google)
      setAutocompleteInitialized(true)
    } else if (inputValue.length < 8 && autocompleteInitialized) {
      // Clean up autocomplete when input length goes below 8
      if (window.google?.maps && autocompleteRef.current) {
        window.google.maps.event.clearInstanceListeners(autocompleteRef.current)
        autocompleteRef.current = null
      }
      setAutocompleteInitialized(false)
    }
  }, [inputValue, scriptStatus, autocompleteInitialized])

  // Initialize autocomplete
  const initializeAutocomplete = (google: typeof window.google) => {
    if (!inputRef.current) {
      setDebug("Input ref not available")
      return
    }
    
    console.log("Initializing Google Places Autocomplete...")
    setDebug("Initializing autocomplete")
    
    try {
      // Clean up any existing autocomplete
      if (autocompleteRef.current) {
        google.maps.event.clearInstanceListeners(autocompleteRef.current)
        autocompleteRef.current = null
      }
      
      // Create the autocomplete instance with country restriction
      const options: google.maps.places.AutocompleteOptions = {
        fields: ["formatted_address", "geometry", "name"],
      }

      // Add country restriction if we have the user's country
      if (userCountry) {
        options.componentRestrictions = {
          country: userCountry
        }
      }
      
      autocompleteRef.current = new google.maps.places.Autocomplete(inputRef.current, options)
      
      console.log("Google Places Autocomplete initialized")
      setDebug(`Autocomplete initialized${userCountry ? ` with country restriction: ${userCountry}` : ''}`)
      
      // Listen for place selection
      const placeChangedListener = () => {
        console.log("Place selected from autocomplete")
        const place = autocompleteRef.current.getPlace()
        
        if (place.geometry?.location) {
          const lat = place.geometry.location.lat()
          const lng = place.geometry.location.lng()
          const address = place.formatted_address || ""
          
          console.log(`Selected place: ${address}, lat: ${lat}, lng: ${lng}`)
          setDebug(`Selected: ${address}`)
          
          setInputValue(address)
          onChange(address)
          
          if (onPlaceSelect) {
            onPlaceSelect({ lat, lng, address })
          }
        } else {
          console.warn("Selected place has no geometry")
          setDebug("Selected place has no geometry")
        }
      }
      
      google.maps.event.addListener(autocompleteRef.current, "place_changed", placeChangedListener)
    } catch (err) {
      const errorMsg = "Error initializing Google Places Autocomplete"
      console.error(errorMsg, err)
      setError(errorMsg)
      setDebug(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  
  // Prevent form submission on Enter key
  useEffect(() => {
    if (!inputRef.current) return
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault()
      }
    }
    
    inputRef.current.addEventListener("keydown", handleKeyDown)
    
    return () => {
      if (inputRef.current) {
        inputRef.current.removeEventListener("keydown", handleKeyDown)
      }
    }
  }, [])
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value
    console.log(`Input value changed: ${newValue}`)
    setInputValue(newValue)
    onChange(newValue)
  }
  
  // Clear the input field
  const handleClear = () => {
    setInputValue("")
    onChange("")
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }
  
  return (
    <div className="relative flex-1">
      <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={inputValue}
        onChange={handleInputChange}
        placeholder={error ? "Enter address manually" : placeholder}
        className={`pl-10 ${inputValue ? 'pr-8' : ''} ${className} ${error ? "border-yellow-500 focus-visible:ring-yellow-500" : ""}`}
        autoComplete="off"
      />
      {inputValue && (
        <button 
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear input"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {error && (
        <div className="text-xs text-yellow-500 mt-1 flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          <span>{error}</span>
        </div>
      )}
      {/* Commented out for now, just for  UI consistency with Production
      {process.env.NODE_ENV === 'development' && debug && (
        <div className="text-xs text-blue-500 mt-1">
          Debug: {debug}
        </div>
      )}
      */}
    </div>
  )
} 