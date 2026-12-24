"use client"

import { useState, useEffect, useRef } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import {
  MapPin,
  DollarSign,
  Star,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Navigation,
  Phone,
  Clock,
  Utensils,
  ChevronRight,
  Search,
  ExternalLink,
  Radar,
  Locate,
  MapIcon,
  Import,
  AlertCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { motion, AnimatePresence, MotionConfig } from "framer-motion"
import { useToast } from "@/components/ui/use-toast"
import { fetchRestaurants, type Restaurant, generatePlacePhotoUrl } from "@/lib/api"
import { Skeleton } from "@/components/ui/skeleton"
import GooglePlacesInput from "@/components/google-places-input"
import { getAddressFromCoordinates } from "@/lib/google-maps"
import { Spinner } from "@/components/ui/spinner"
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel"

const formSchema = z.object({
  location: z.string().min(2, {
    message: "Please enter a valid location.",
  }),
  maxDistance: z.number().min(0.5).max(50),
  minRating: z.number().min(1).max(5),
  priceRange: z.array(z.number()).min(1),
  foodType: z.enum(["any", "asian", "western"], {
    required_error: "Please select a food type.",
  }),
  openNow: z.boolean(),
})

interface RestaurantRandomizerProps {
  onShowDonationModal?: () => void
}

// Today's line from Google's opening hours ("Saturday: 11 AM – 10 PM"), without the day name.
// Google lists the days Monday first; match by English day name and fall back to that order.
function getTodaysHours(restaurant: Restaurant): string | null {
  const days = restaurant.openingHours?.weekdayDescriptions
  if (!days || days.length !== 7) return null
  const now = new Date()
  const todayName = now.toLocaleDateString("en-US", { weekday: "long" })
  const line = days.find((day) => day.startsWith(`${todayName}:`)) ?? days[(now.getDay() + 6) % 7]
  return line.replace(/^[^:]+:\s*/, "")
}

function getMapsUrl(restaurant: Restaurant): string {
  // On phones a name + coordinates search opens the Maps app more reliably; desktop uses the exact place ID
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
  if (isMobile) {
    const encodedName = encodeURIComponent(restaurant.name)
    return `https://www.google.com/maps/search/${encodedName}/@${restaurant.location.lat},${restaurant.location.lng},15z`
  }
  return `https://www.google.com/maps/place/?q=place_id:${restaurant.placeId}`
}

export default function RestaurantRandomizer({ onShowDonationModal }: RestaurantRandomizerProps) {
  const [currentRestaurant, setCurrentRestaurant] = useState<Restaurant | null>(null)
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [userLocation, setUserLocation] = useState({ lat: 40.7128, lng: -74.006 }) // Default to NYC
  const [likedRestaurants, setLikedRestaurants] = useState<string[]>([])
  const [dislikedRestaurants, setDislikedRestaurants] = useState<string[]>([])
  const [showResults, setShowResults] = useState(false)
  const { toast } = useToast()
  const [isLoadingTryAnother, setIsLoadingTryAnother] = useState(false)
  const [loadingPhotos, setLoadingPhotos] = useState<{ [key: string]: boolean }>({})
  const [photoErrors, setPhotoErrors] = useState<{ [key: string]: boolean }>({})
  const [visiblePhotoIndex, setVisiblePhotoIndex] = useState(0)
  const [photoUrls, setPhotoUrls] = useState<{ [key: string]: string }>({})
  const carouselRef = useRef<any>(null) // For Shadcn Carousel API if needed
  const photoRefs = useRef<{ [key: string]: HTMLDivElement | null }>({})
  // The results render as the first item of the layout grid, so the grid's top edge is where they start
  const resultsTopRef = useRef<HTMLDivElement>(null)
  // Bumped after each successful search; the effect below then brings the results into view
  const [scrollToResultsRequest, setScrollToResultsRequest] = useState(0)
  const MAX_PHOTOS_TO_DISPLAY = 4; // Reduced from 6 to 4 for cost optimization
  const INITIAL_PHOTOS_TO_LOAD = 2; // Load first 2 photos immediately, rest lazily

  // Track button clicks and show donation modal after 2 clicks
  // Modal will reappear every 2 months even if user has seen it or donated before
  const trackButtonClick = () => {
    if (typeof window === 'undefined') return

    const STORAGE_KEY = 'restaurant_randomizer_button_clicks'
    const MODAL_SHOWN_KEY = 'restaurant_randomizer_donation_modal_shown'
    const LAST_DONATION_KEY = 'restaurant_randomizer_last_donation'
    const TWO_MONTHS_MS = 60 * 24 * 60 * 60 * 1000 // 60 days in milliseconds (approximately 2 months)

    const lastModalShown = localStorage.getItem(MODAL_SHOWN_KEY)
    const lastDonation = localStorage.getItem(LAST_DONATION_KEY)
    const now = Date.now()

    // Determine the most recent timestamp (either last modal shown or last donation)
    let lastRelevantTimestamp: number | null = null
    if (lastModalShown && lastDonation) {
      // Use the more recent of the two
      lastRelevantTimestamp = Math.max(
        parseInt(lastModalShown, 10),
        parseInt(lastDonation, 10)
      )
    } else if (lastModalShown) {
      lastRelevantTimestamp = parseInt(lastModalShown, 10)
    } else if (lastDonation) {
      lastRelevantTimestamp = parseInt(lastDonation, 10)
    }

    // Check if 2 months have passed since last modal or donation
    const shouldShowBasedOnTime = !lastRelevantTimestamp || 
      (now - lastRelevantTimestamp >= TWO_MONTHS_MS)

    // Get current click count
    const currentCount = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
    const newCount = currentCount + 1

    // Store new count
    localStorage.setItem(STORAGE_KEY, newCount.toString())

    // Show modal if count reaches 2 AND 2 months have passed (or never shown before)
    if (newCount >= 2 && onShowDonationModal && shouldShowBasedOnTime) {
      // Store current timestamp when showing modal
      localStorage.setItem(MODAL_SHOWN_KEY, now.toString())
      // Reset click count so it can trigger again in the future
      localStorage.setItem(STORAGE_KEY, '0')
      // Small delay to ensure smooth UX
      setTimeout(() => {
        onShowDonationModal()
      }, 500)
    }
  }

  const handleTryAnother = () => {
    // Track button click
    trackButtonClick()
    
    setIsLoadingTryAnother(true); // Start loading animation
    
    setTimeout(() => {
      // After 3 seconds, get a new random restaurant
      if (restaurants.length === 0) {
        toast({
          title: "No restaurants found",
          description: "Try adjusting your filters to find more options.",
          variant: "destructive",
        });
      } else {
        // Filter out disliked restaurants if possible
        const filteredList = restaurants.filter((r) => !dislikedRestaurants.includes(r.id));
        const list = filteredList.length > 0 ? filteredList : restaurants;
        const randomIndex = Math.floor(Math.random() * list.length);
        setCurrentRestaurant(list[randomIndex]);
      }
      setIsLoadingTryAnother(false); // Stop loading animation
    }, 2000); // 2 seconds delay
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      location: "",
      maxDistance: 1,
      minRating: 4,
      priceRange: [1, 2],
      foodType: "any",
      openNow: false,
    },
  })

  useEffect(() => {
    // Try to get user's location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          // Only set the coordinates for distance calculation, but don't fill the input
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          })
          
          // Remove this section that automatically fills in the address
          /* 
          getAddressFromCoordinates(position.coords.latitude, position.coords.longitude)
            .then((address) => {
              if (address) {
                form.setValue("location", address)
              } else {
                // Fallback if geocoding fails
                form.setValue("location", "Current Location")
              }
            })
            .catch(() => {
              // Fallback if geocoding fails
              form.setValue("location", "Current Location")
            })
          */
        },
        (error) => {
          console.error("Error getting location:", error)
          // Don't show this as an error - it's a normal user choice to deny location
          if (error.code === 1) { // PERMISSION_DENIED
            console.log("User denied geolocation permission - this is not an error")
            toast({
              title: "Location access denied",
              description: "Please enter your location manually.",
            })
          } else {
            toast({
              title: "Error getting location",
              description: "Please enter your location manually.",
              variant: "destructive",
            })
          }
          // No need to set a default location if geolocation fails
          // form.setValue("location", "")
        },
        // Add options with a longer timeout
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        }
      )
    }
  }, [form, toast])

  async function onSubmit(values: z.infer<typeof formSchema>) {
    // Track button click
    trackButtonClick()
    
    setIsLoading(true)
    try {
      // Log the search query to MongoDB
      fetch("/api/log-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxDistance: values.maxDistance,
          minRating: values.minRating,
          foodType: values.foodType,
          priceRange: values.priceRange,
          openNow: values.openNow,
        }),
      })
      const results = await fetchRestaurants({
        location: values.location,
        userLocation,
        radius: Math.round(values.maxDistance * 1000), // Convert km to meters
        cuisine: values.foodType === 'any' ? 'all' : values.foodType,
        priceLevels: values.priceRange,
        rating: values.minRating,
        openNow: values.openNow,
      })

      if (results.length === 0) {
        // Hide any earlier pick (it came from different filters) and keep the user at the form to adjust
        setRestaurants([])
        setCurrentRestaurant(null)
        setShowResults(false)
        toast({
          title: "No restaurants matched",
          description: "Try a larger distance, a lower minimum rating, or more price ranges.",
          variant: "destructive",
        })
        return
      }

      // No "found" toast here: the result card itself is the confirmation, and on phones a toast covers its title
      setRestaurants(results)
      getRandomRestaurant(results)
      setShowResults(true)
      setScrollToResultsRequest((n) => n + 1)
    } catch (error) {
      console.error("Error fetching restaurants:", error)
      toast({
        title: "Error finding restaurants",
        description: "Please try again with different criteria.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  function getRandomRestaurant(restaurantList = restaurants) {
    if (restaurantList.length === 0) {
      toast({
        title: "No restaurants found",
        description: "Try adjusting your filters to find more options.",
        variant: "destructive",
      })
      return
    }

    // Filter out disliked restaurants if possible
    const filteredList = restaurantList.filter((r) => !dislikedRestaurants.includes(r.id))

    // If all restaurants are disliked, use the full list
    const list = filteredList.length > 0 ? filteredList : restaurantList

    // Get a random restaurant
    const randomIndex = Math.floor(Math.random() * list.length)
    setCurrentRestaurant(list[randomIndex])
  }

  function handleLike() {
    if (!currentRestaurant) return

    // Remove from disliked if it was there
    setDislikedRestaurants((prev) => prev.filter((id) => id !== currentRestaurant.id))

    // Add to liked if not already there
    if (!likedRestaurants.includes(currentRestaurant.id)) {
      setLikedRestaurants((prev) => [...prev, currentRestaurant.id])

      toast({
        title: "Added to favorites",
        description: `You liked ${currentRestaurant.name}!`,
      })
    }

    // Get a new recommendation
    getRandomRestaurant()
  }

  function handleDislike() {
    if (!currentRestaurant) return

    // Remove from liked if it was there
    setLikedRestaurants((prev) => prev.filter((id) => id !== currentRestaurant.id))

    // Add to disliked if not already there
    if (!dislikedRestaurants.includes(currentRestaurant.id)) {
      setDislikedRestaurants((prev) => [...prev, currentRestaurant.id])

      toast({
        title: "Removed from recommendations",
        description: `You won't see ${currentRestaurant.name} in future recommendations.`,
      })
    }

    // Get a new recommendation
    getRandomRestaurant()
  }

  // Function to handle photo loading
  const handlePhotoLoad = (photoId: string) => {
    console.log(`=== PHOTO LOADED SUCCESSFULLY ===`)
    console.log('Photo ID:', photoId)
    setLoadingPhotos(prev => ({ ...prev, [photoId]: false }))
    setPhotoErrors(prev => ({ ...prev, [photoId]: false }));
  }

  // Function to handle photo error
  const handlePhotoError = (photoId: string) => {
    console.error(`=== PHOTO LOAD ERROR ===`)
    console.error('Photo ID:', photoId)
    console.error('Photo URL was:', photoUrls[photoId])
    setLoadingPhotos(prev => ({ ...prev, [photoId]: false })); // Ensure loading spinner stops
    setPhotoErrors(prev => ({ ...prev, [photoId]: true }));    // Mark this photoId as having an error
    console.warn(`Photo failed to load: ${photoId}`);
    // No need to return anything specific from an error handler that primarily sets state
  };

  // Generate URL for a photo using the new Places API
  const generatePhotoUrl = (
    photoItem: { name: string; widthPx: number; heightPx: number; photoUri?: string }, // Updated to include photoUri
    photoId: string
  ) => {
    console.log('=== GENERATE PHOTO URL CALLED ===')
    console.log('Photo ID:', photoId)
    console.log('Photo Item:', photoItem)
    console.log('Current states:', {
      isLoading: loadingPhotos[photoId],
      hasUrl: !!photoUrls[photoId], 
      hasError: photoErrors[photoId]
    })

    if (loadingPhotos[photoId] || photoUrls[photoId] || photoErrors[photoId]) {
      console.log(`Skipping photo ${photoId} - already processed`)
      return;
    }

    // Check if photoUri is available - use it directly without API call
    if (photoItem.photoUri) {
      console.log(`Using photoUri directly for ${photoId} (no API call needed)`)
      setPhotoUrls(prev => ({ ...prev, [photoId]: photoItem.photoUri! }));
      setLoadingPhotos(prev => ({ ...prev, [photoId]: false }));
      setPhotoErrors(prev => ({ ...prev, [photoId]: false }));
      return;
    }

    console.log(`Starting photo generation for ${photoId}`)
    setLoadingPhotos(prev => ({ ...prev, [photoId]: true }));
    setPhotoErrors(prev => ({ ...prev, [photoId]: false }));

    try {
      // Use the new Places API photo URL generation (reduced resolution for cost optimization)
      console.log(`Calling generatePlacePhotoUrl with name: ${photoItem.name}`)
      const url = generatePlacePhotoUrl(photoItem.name, 400, 300);
      console.log(`Generated URL for ${photoId}:`, url)
      
      if (url) {
        setPhotoUrls(prev => ({ ...prev, [photoId]: url }));
        setLoadingPhotos(prev => ({ ...prev, [photoId]: false })); // Clear loading immediately after URL is set
        console.log(`Photo URL set for ${photoId} and loading cleared`)
      } else {
        console.error(`No URL generated for ${photoId}`)
        handlePhotoError(photoId);
      }
    } catch (error) {
      console.error(`Error generating photo URL for ${photoId}:`, error);
      handlePhotoError(photoId);
    }
  }

  // Handle carousel slide change
  const handleSlideChange = (index: number) => {
    setVisiblePhotoIndex(index)
  }

  // Reset states when restaurant changes and load initial photos
  useEffect(() => {
    console.log('=== RESTAURANT CHANGED USEEFFECT ===')
    console.log('Current Restaurant:', currentRestaurant?.name)
    
    if (currentRestaurant) {
      console.log('Resetting photo states...')
      setLoadingPhotos({})
      setPhotoErrors({})
      setPhotoUrls({})
      photoRefs.current = {}
      
      console.log('Restaurant photos data:', currentRestaurant.photos)
      console.log('Photos count:', currentRestaurant.photos?.length || 0)
      
      if (currentRestaurant.photos && currentRestaurant.photos.length > 0) {
        const photosToDisplay = currentRestaurant.photos.slice(0, MAX_PHOTOS_TO_DISPLAY);
        console.log(`Restaurant has ${currentRestaurant.photos.length} photos, displaying ${photosToDisplay.length}`);
        
        // Load first few photos immediately (lazy load the rest)
        const initialPhotos = photosToDisplay.slice(0, INITIAL_PHOTOS_TO_LOAD);
        console.log(`Loading ${initialPhotos.length} photos immediately, ${photosToDisplay.length - initialPhotos.length} will load on demand`);
        
        initialPhotos.forEach((photoItem, index) => {
          const photoId = `${currentRestaurant.id}-${index}`;
          console.log(`Scheduling initial photo load for ${photoId} in ${index * 50}ms`, photoItem);
          
          setTimeout(() => {
            generatePhotoUrl(photoItem, photoId);
          }, index * 50); // Stagger by 50ms
        });
      } else {
        console.log("Current restaurant has no photos.");
      }
    } else {
      console.log('No current restaurant set')
    }
  }, [currentRestaurant])

  // On single-column layouts (phones, tablets) the results sit above the search form, so they
  // appear off-screen after the user scrolls down to tap "Find Restaurant". Bring them into view.
  useEffect(() => {
    if (scrollToResultsRequest === 0) return
    const resultsTop = resultsTopRef.current
    if (!resultsTop) return

    // Leave the page alone when the results already start on screen (e.g. the two-column desktop layout)
    const { top } = resultsTop.getBoundingClientRect()
    if (top >= 0 && top < window.innerHeight) return

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    resultsTop.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" })
  }, [scrollToResultsRequest])

  // Set up Intersection Observer for lazy loading photos
  useEffect(() => {
    if (!currentRestaurant || !currentRestaurant.photos) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const photoId = entry.target.getAttribute('data-photo-id')
            if (photoId) {
              // Extract index from photoId (format: restaurantId-index)
              const index = parseInt(photoId.split('-').pop() || '0')
              const photoItem = currentRestaurant.photos?.[index]
              
              if (photoItem && !photoUrls[photoId] && !loadingPhotos[photoId] && !photoErrors[photoId]) {
                console.log(`Lazy loading photo ${photoId} (index ${index})`)
                generatePhotoUrl(photoItem, photoId)
              }
              
              // Unobserve once loaded
              observer.unobserve(entry.target)
            }
          }
        })
      },
      {
        rootMargin: '50px', // Start loading 50px before photo becomes visible
        threshold: 0.1
      }
    )

    // Observe all photo containers
    Object.values(photoRefs.current).forEach((ref) => {
      if (ref) {
        observer.observe(ref)
      }
    })

    return () => {
      observer.disconnect()
    }
  }, [currentRestaurant, photoUrls, loadingPhotos, photoErrors])

  return (
    // Drop the slide/scale part of animations for people who ask their OS for reduced motion
    <MotionConfig reducedMotion="user">
    <div className="max-w-4xl mx-auto">
      <div
        ref={resultsTopRef}
        className={`grid scroll-mt-4 gap-6 ${showResults ? "md:grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}
      >
        
        {/* Moved show results, 255-400 was right at the end after the motion.div */}
        {showResults && (
          <AnimatePresence mode="wait">
            {currentRestaurant ? (
              <motion.div
                key="results"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.5 }}
                className="flex flex-col gap-6"
              >
                <Card className="overflow-hidden border-2 border-primary/20 relative">
                  {isLoadingTryAnother && (
                    <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
                      <div className="flex flex-col items-center gap-4">
                        <Spinner/> 
                        <p className="text-sm text-muted-foreground">Finding your next restaurant...</p> 
                        </div>
                      </div>
                  )}
                  
                  <CardHeader className="bg-muted/50">
                    <h2 className="text-2xl font-bold leading-tight tracking-tight text-balance">
                      {currentRestaurant.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Badge variant="secondary" className="bg-primary/10">
                        {currentRestaurant.cuisine}
                      </Badge>
                      {/* Star stays yellow as decoration; the number uses body text color, since yellow text fails contrast on light backgrounds */}
                      <div className="flex items-center gap-1 text-sm">
                        <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" aria-hidden="true" />
                        <span className="font-semibold">{currentRestaurant.rating}</span>
                        <span className="text-muted-foreground">({currentRestaurant.reviewCount} reviews)</span>
                      </div>
                    </div>
                    {restaurants.length > 1 && (
                      <p className="text-sm text-muted-foreground">
                        Picked at random from {restaurants.length} matches
                      </p>
                    )}
                  </CardHeader>

                  <CardContent className="pt-4">
                    {currentRestaurant.photos && currentRestaurant.photos.length > 0 && (
                      <div className="mb-6">
                        <Carousel
                          opts={{
                            align: "start",
                            loop: currentRestaurant.photos.slice(0, MAX_PHOTOS_TO_DISPLAY).length > 2, // Loop if enough items
                          }}
                          className="w-full"
                          // onSlideChange is not part of Shadcn Carousel, use its API if needed for visiblePhotoIndex
                          // For Shadcn Carousel, you might need to use its API instance from the ref to get current slide
                        >
                          <CarouselContent>
                            {currentRestaurant.photos.slice(0, MAX_PHOTOS_TO_DISPLAY).map((photoItem, index) => {
                              const photoId = `${currentRestaurant.id}-${index}`;
                              // The URL is now generated proactively in useEffect or on demand if not yet available
                              // const photoUrl = photoUrls[photoId]; // URL should be available from state

                              return (
                                <CarouselItem key={photoId} className="basis-1/2 sm:basis-1/3 md:basis-1/4 lg:basis-1/3"> {/* Adjust basis for desired items visible */}
                                  <div className="p-1">
                                    <div 
                                      ref={(el) => {
                                        photoRefs.current[photoId] = el
                                      }}
                                      data-photo-id={photoId}
                                      className="overflow-hidden rounded-lg relative aspect-[4/3]"> {/* Maintain aspect ratio */}
                                      {loadingPhotos[photoId] && ( // Show skeleton if actively loading or URL not yet set
                                        <Skeleton className="absolute inset-0 w-full h-full" />
                                      )}
                                      {photoErrors[photoId] && (
                                        <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-muted text-muted-foreground">
                                          <AlertCircle className="h-8 w-8 mr-2" />
                                          <span>Image failed</span>
                                        </div>
                                      )}
                                      {!loadingPhotos[photoId] && photoUrls[photoId] && !photoErrors[photoId] && (
                                        <img
                                          src={photoUrls[photoId]}
                                          alt={`${currentRestaurant.name} photo ${index + 1}`}
                                          className="absolute inset-0 w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                          onLoad={() => handlePhotoLoad(photoId)}
                                          onError={() => handlePhotoError(photoId)}
                                          loading="lazy" // Add browser-level lazy loading
                                        />
                                      )}
                                      {/* Fallback if no URL, not loading, and not error (e.g., initial state before useEffect kicks in) */}
                                      {!photoUrls[photoId] && !loadingPhotos[photoId] && !photoErrors[photoId] && (
                                        <Skeleton className="absolute inset-0 w-full h-full" />
                                      )}
                                    </div>
                                  </div>
                                </CarouselItem>
                              );
                            })}
                          </CarouselContent>
                          {currentRestaurant.photos.slice(0, MAX_PHOTOS_TO_DISPLAY).length > 1 && (
                            <>
                              <CarouselPrevious className="absolute left-2 top-1/2 -translate-y-1/2 z-10" />
                              <CarouselNext className="absolute right-2 top-1/2 -translate-y-1/2 z-10" />
                            </>
                          )}
                        </Carousel>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <MapPin className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Distance</p>
                          <p className="text-sm text-muted-foreground">
                            {typeof currentRestaurant.distance === "number"
                              ? `${currentRestaurant.distance.toFixed(1)} km away`
                              : "Not available"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <DollarSign className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Price</p>
                          <p className="text-sm text-muted-foreground">
                            {currentRestaurant.priceLevel ? "$".repeat(currentRestaurant.priceLevel) : "Not listed"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <Clock className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Hours today</p>
                          <p className="text-sm text-muted-foreground">{getTodaysHours(currentRestaurant) ?? "Not listed"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <Phone className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Contact</p>
                          {currentRestaurant.phone ? (
                            // Tap to call on phones; the padding/negative margin grows the tap area without moving the layout
                            <a
                              href={`tel:${currentRestaurant.phone.replace(/[^\d+]/g, "")}`}
                              className="-my-2 inline-block whitespace-nowrap py-2 text-sm text-primary underline-offset-4 hover:underline"
                            >
                              {currentRestaurant.phone}
                            </a>
                          ) : (
                            <p className="text-sm text-muted-foreground">Not listed</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="border-t bg-muted/30 p-4">
                    {/* Stacked full-width on phones, side by side from sm up */}
                    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                      <Button
                        variant="outline"
                        size="lg"
                        onClick={handleTryAnother}
                        disabled={isLoadingTryAnother}
                        className="h-12 px-4 text-base font-semibold border-2 border-primary/40 text-primary hover:bg-primary/10 hover:text-primary [&_svg]:size-5"
                      >
                        <RefreshCw aria-hidden="true" />
                        Try Another
                      </Button>
                      {/* A real link, so it can also be long-pressed to copy or share */}
                      <Button asChild size="lg" className="h-12 px-4 text-base font-semibold shadow-md [&_svg]:size-5">
                        <a href={getMapsUrl(currentRestaurant)} target="_blank" rel="noopener noreferrer">
                          <ExternalLink aria-hidden="true" />
                          Open in Maps
                        </a>
                      </Button>
                    </div>
                    {/* <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={handleDislike}
                        className={`gap-2 ${dislikedRestaurants.includes(currentRestaurant.id) ? "bg-destructive/10 border-destructive/50 text-destructive" : ""}`}
                      >
                        <ThumbsDown className="h-4 w-4" />
                        Not for me
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleLike}
                        className={`gap-2 ${likedRestaurants.includes(currentRestaurant.id) ? "bg-primary/90" : ""}`}
                      >
                        <ThumbsUp className="h-4 w-4" />I like it!
                      </Button>
                    </div>*/}
                  </CardFooter>
                </Card>
              </motion.div>
            ) : null}
          </AnimatePresence>
        )}

        {/* initial={false}: render the form fully visible in the server HTML instead of fading it in after
            hydration, so it shows up immediately on slow phones */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className={showResults ? "" : "max-w-xl mx-auto w-full"}
        >
          <Card className="overflow-hidden border-2 border-primary/20">
            <CardHeader className="bg-muted/50">
              <CardTitle className="flex items-center gap-2">
                <Search className="h-5 w-5 text-primary" />
                Find Your Next Meal
              </CardTitle>
              <CardDescription>Enter your preferences to get a personalized restaurant recommendation</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location</FormLabel>
                        <FormControl>
                          <div className="flex items-center space-x-2">
                            <GooglePlacesInput
                              value={field.value}
                              onChange={field.onChange}
                              onPlaceSelect={(place) => {
                                setUserLocation({ lat: place.lat, lng: place.lng })
                              }}
                              className="h-11"
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              aria-label="Use my current location"
                              title="Use my current location"
                              onClick={() => {
                                if (navigator.geolocation) {
                                  // Show a loading state
                                  toast({
                                    title: "Getting your location",
                                    description: "Please allow location access when prompted.",
                                  })
                                  
                                  navigator.geolocation.getCurrentPosition(
                                    (position) => {
                                      const lat = position.coords.latitude
                                      const lng = position.coords.longitude
                                      setUserLocation({ lat, lng })
                                      
                                      // Show loading toast while geocoding
                                      toast({
                                        title: "Finding your address",
                                        description: "Converting coordinates to an address...",
                                      })
                                      
                                      getAddressFromCoordinates(lat, lng).then((address: string | null) => {
                                        if (address) {
                                          form.setValue("location", address)
                                          toast({
                                            title: "Location set",
                                            description: `Your location: ${address}`,
                                          })
                                        } else {
                                          form.setValue("location", "Current Location")
                                          toast({
                                            title: "Location set",
                                            description: "Using your current coordinates",
                                          })
                                        }
                                      }).catch(error => {
                                        console.error("Error getting address:", error)
                                        form.setValue("location", "Current Location")
                                        toast({
                                          title: "Location set",
                                          description: "Using your current coordinates",
                                        })
                                      })
                                    },
                                    (error) => {
                                      console.error("Error getting location:", error)
                                      // Don't show this as an error - it's a normal user choice to deny location
                                      if (error.code === 1) { // PERMISSION_DENIED
                                        console.log("User denied geolocation permission - this is not an error")
                                        toast({
                                          title: "Location access denied",
                                          description: "Please enter your location manually.",
                                        })
                                      } else {
                                        toast({
                                          title: "Error getting location",
                                          description: "Please enter your location manually.",
                                          variant: "destructive",
                                        })
                                      }
                                    },
                                    // Add options with a longer timeout
                                    {
                                      enableHighAccuracy: true,
                                      timeout: 10000,
                                      maximumAge: 0
                                    }
                                  )
                                } else {
                                  toast({
                                    title: "Geolocation not supported",
                                    description: "Your browser doesn't support geolocation. Please enter your location manually.",
                                    variant: "destructive",
                                  })
                                }
                              }}
                              className="h-11 w-11 flex-shrink-0 hover:bg-primary/10 hover:text-primary"
                            >
                              <Locate className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </FormControl>
                        <FormDescription>Enter your location or use your current position</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="maxDistance"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex justify-between items-center">
                          <FormLabel>Maximum Distance</FormLabel>
                          <span className="text-sm font-medium text-primary">{field.value} km</span>
                        </div>
                        <FormControl>
                          <Slider
                            min={0.5}
                            max={10}
                            step={0.5}
                            value={[field.value]}
                            onValueChange={(value) => field.onChange(value[0])}
                            className="py-4"
                          />
                        </FormControl>
                        <FormDescription>How far are you willing to travel?</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="minRating"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex justify-between items-center">
                          <FormLabel>Minimum Rating</FormLabel>
                          <div className="flex items-center">
                            <span className="text-sm font-medium text-primary mr-1">{field.value}</span>
                            <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                          </div>
                        </div>
                        <FormControl>
                          <Slider
                            min={3}
                            max={4.8}
                            step={0.5}
                            value={[field.value]}
                            onValueChange={(value) => field.onChange(value[0])}
                            className="py-4"
                          />
                        </FormControl>
                        <FormDescription>Minimum star rating on Google Maps</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="foodType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Food Type</FormLabel>
                        <FormControl>
                          <div className="grid grid-cols-3 gap-2">
                            <Button
                              type="button"
                              variant={field.value === "any" ? "default" : "outline"}
                              aria-pressed={field.value === "any"}
                              onClick={() => field.onChange("any")}
                              className="flex flex-col items-center gap-2 h-auto py-3"
                            >
                              <span className="text-sm">Any</span>
                            </Button>
                            <Button
                              type="button"
                              variant={field.value === "asian" ? "default" : "outline"}
                              aria-pressed={field.value === "asian"}
                              onClick={() => field.onChange("asian")}
                              className="flex flex-col items-center gap-2 h-auto py-3"
                            >
                              <span className="text-sm">Asian</span>
                            </Button>
                            <Button
                              type="button"
                              variant={field.value === "western" ? "default" : "outline"}
                              aria-pressed={field.value === "western"}
                              onClick={() => field.onChange("western")}
                              className="flex flex-col items-center gap-2 h-auto py-3"
                            >
                              <span className="text-sm">Western</span>
                            </Button>
                          </div>
                        </FormControl>
                        <FormDescription>Select your preferred cuisine type</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="priceRange"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Price Range</FormLabel>
                        <FormControl>
                          <div className="grid grid-cols-4 gap-2">
                            {[1, 2, 3, 4].map((price) => (
                              <Button
                                key={price}
                                type="button"
                                variant={field.value.includes(price) ? "default" : "outline"}
                                onClick={() => {
                                  const newValue = field.value.includes(price)
                                    ? field.value.filter((p) => p !== price)
                                    : [...field.value, price]

                                  // Ensure at least one price range is selected
                                  if (newValue.length > 0) {
                                    field.onChange(newValue)
                                  }
                                }}
                                aria-pressed={field.value.includes(price)}
                                className={`h-11 flex-1 ${field.value.includes(price) ? "shadow-md" : ""}`}
                              >
                                {Array(price).fill("$").join("")}
                              </Button>
                            ))}
                          </div>
                        </FormControl>
                        <FormDescription>Select all price ranges that match your budget</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="openNow"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel className="text-base">Open Now</FormLabel>
                          <FormDescription>
                            Only show restaurants that are currently open
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    className="group relative h-12 w-full overflow-hidden text-base font-semibold shadow-md [&_svg]:size-5"
                    disabled={isLoading}
                  >
                    <span className="relative z-10 flex items-center justify-center gap-2">
                      {isLoading ? (
                        <>
                          <RefreshCw className="animate-spin" aria-hidden="true" />
                          Finding restaurants…
                        </>
                      ) : (
                        <>
                          <Utensils aria-hidden="true" />
                          Find Restaurant
                        </>
                      )}
                    </span>
                    <span className="absolute inset-0 bg-gradient-to-r from-primary/80 to-purple-600/80 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></span>
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </motion.div>

        {/* where the old showResults was */}
      </div>
    </div>
    </MotionConfig>
  )
}

