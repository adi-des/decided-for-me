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
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { fetchRestaurants, type Restaurant } from "@/lib/api"
import RestaurantMap from "@/components/restaurant-map"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { motion, AnimatePresence } from "framer-motion"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import GooglePlacesInput from "@/components/google-places-input"
import { getAddressFromCoordinates } from "@/lib/google-maps"
import { Spinner } from "@/components/ui/spinner" // if it doesn't work try "/ui/spinner" as location
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel"

const formSchema = z.object({
  location: z.string().min(2, {
    message: "Please enter a valid location.",
  }),
  maxDistance: z.number().min(1).max(50),
  minRating: z.number().min(1).max(5),
  priceRange: z.array(z.number()).min(1),
  foodType: z.enum(["any", "asian", "western"], {
    required_error: "Please select a food type.",
  }),
})

export default function RestaurantRandomizer() {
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
  const carouselRef = useRef<HTMLDivElement>(null)

  const handleTryAnother = () => {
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
    setIsLoading(true)
    try {
      const results = await fetchRestaurants({
        location: values.location,
        maxDistance: values.maxDistance,
        minRating: values.minRating,
        priceRange: values.priceRange,
        userLocation,
        foodType: values.foodType, // Added missing foodType parameter
      })

      setRestaurants(results)
      getRandomRestaurant(results)
      setShowResults(true)

      {/*toast({
        title: "Restaurants found!",
        description: `Found ${results.length} restaurants matching your criteria.`,
      })*/}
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

  const renderPriceRange = (range: number[]) => {
    return range.map((price) => (
      <Badge key={price} variant="outline" className="mr-1">
        {Array(price).fill("$").join("")}
      </Badge>
    ))
  }

  // Function to handle photo loading
  const handlePhotoLoad = (photoId: string) => {
    setLoadingPhotos(prev => ({ ...prev, [photoId]: false }))
  }

  // Function to handle photo error
  const handlePhotoError = (photoId: string) => {
    setLoadingPhotos(prev => ({ ...prev, [photoId]: false }))
    setPhotoErrors(prev => ({ ...prev, [photoId]: true }))
  }

  // Generate URL for a photo
  const generatePhotoUrl = (photo: google.maps.places.PlacePhoto, photoId: string) => {
    if (!photoUrls[photoId]) {
      const url = photo.getUrl({ maxWidth: 800, maxHeight: 600 })
      setPhotoUrls(prev => ({ ...prev, [photoId]: url }))
    }
    return photoUrls[photoId]
  }

  // Handle carousel slide change
  const handleSlideChange = (index: number) => {
    setVisiblePhotoIndex(index)
  }

  // Reset states when restaurant changes
  useEffect(() => {
    if (currentRestaurant) {
      setLoadingPhotos({})
      setPhotoErrors({})
      setPhotoUrls({})
      setVisiblePhotoIndex(0)
    }
  }, [currentRestaurant])

  return (
    <div className="max-w-4xl mx-auto">
      <div className={`grid gap-6 ${showResults ? "md:grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
        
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
                    <CardTitle className="text-2xl font-bold">{currentRestaurant.name}</CardTitle>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="bg-primary/10">
                        {currentRestaurant.cuisine}
                      </Badge>
                      <div className="flex items-center gap-1 text-yellow-400">
                        <Star className="h-4 w-4 fill-yellow-400" />
                        <span>{currentRestaurant.rating}</span>
                        <span className="text-muted-foreground">({currentRestaurant.reviewCount})</span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4">
                    {currentRestaurant.photos && currentRestaurant.photos.length > 0 && (
                      <div className="mb-6">
                        <Carousel 
                          className="w-full"
                          ref={carouselRef}
                        >
                          <CarouselContent>
                            {currentRestaurant.photos.slice(0, 6).map((photo, index) => {
                              const photoId = `${currentRestaurant.id}-${index}`
                              const isVisible = Math.abs(index - visiblePhotoIndex) <= 1
                              
                              // Generate URL only for visible photos
                              if (isVisible && !photoUrls[photoId]) {
                                generatePhotoUrl(photo, photoId)
                              }

                              return (
                                <CarouselItem key={index} className="md:basis-1/2 lg:basis-1/3">
                                  <div className="p-1">
                                    <div className="overflow-hidden rounded-lg relative">
                                      {loadingPhotos[photoId] !== false && (
                                        <Skeleton className="w-full h-48" />
                                      )}
                                      {!photoErrors[photoId] && photoUrls[photoId] && (
                                        <img
                                          src={photoUrls[photoId]}
                                          alt={`${currentRestaurant.name} photo ${index + 1}`}
                                          className={`w-full h-48 object-cover hover:scale-105 transition-transform duration-300 ${
                                            loadingPhotos[photoId] !== false ? 'opacity-0' : 'opacity-100'
                                          }`}
                                          onLoad={() => handlePhotoLoad(photoId)}
                                          onError={() => handlePhotoError(photoId)}
                                        />
                                      )}
                                      {photoErrors[photoId] && (
                                        <div className="w-full h-48 flex items-center justify-center bg-muted text-muted-foreground">
                                          <span>Failed to load image</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </CarouselItem>
                              )
                            })}
                          </CarouselContent>
                          <CarouselPrevious />
                          <CarouselNext />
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
                            {currentRestaurant.distance.toFixed(1)} KMs away
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <DollarSign className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Price Range</p>
                          <div className="flex">{renderPriceRange(currentRestaurant.priceRange)}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <Clock className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Hours</p>
                          <p className="text-sm text-muted-foreground">{currentRestaurant.hours}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="p-1 bg-primary/10">
                          <Phone className="h-4 w-4 text-primary" />
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">Contact</p>
                          <p className="text-sm text-muted-foreground">{currentRestaurant.phone}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="flex justify-between border-t bg-muted/30 p-4">
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={handleTryAnother} className="gap-2" disabled={isLoadingTryAnother}>
                          <>
                            <RefreshCw className="h-4 w-4" />
                            Try Another
                          </>
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          // Open in Google Maps
                          window.open(
                            `https://www.google.com/maps/place/?q=place_id:${currentRestaurant.placeId}`,
                            '_blank'
                          )
                        }}
                        className="gap-2"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Open in Maps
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
            ) : (
              <motion.div
                key="no-results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col gap-6"
              >
                <Card className="flex flex-col items-center justify-center h-full p-8">
                  <CardHeader>
                    <CardTitle className="text-center">Looking for restaurants...</CardTitle>
                    <CardDescription className="text-center">
                      Please wait while we find restaurants that match your criteria
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex justify-center">
                      <RefreshCw className="h-20 w-20 text-muted-foreground animate-spin" />
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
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
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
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
                              className="flex-shrink-0 hover:bg-primary/10 hover:text-primary"
                            >
                              <Locate className="h-4 w-4" />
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
                          <span className="text-sm font-medium text-primary">{field.value} KMs</span>
                        </div>
                        <FormControl>
                          <Slider
                            min={1}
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
                            min={1}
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

                  {/* <FormField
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
                              onClick={() => field.onChange("any")}
                              className="flex flex-col items-center gap-2 h-auto py-3"
                            >
                              <span className="text-sm">Any</span>
                            </Button>
                            <Button
                              type="button"
                              variant={field.value === "asian" ? "default" : "outline"}
                              onClick={() => field.onChange("asian")}
                              className="flex flex-col items-center gap-2 h-auto py-3"
                            >
                              <span className="text-sm">Asian</span>
                            </Button>
                            <Button
                              type="button"
                              variant={field.value === "western" ? "default" : "outline"}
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
                  /> */}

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
                                className={`flex-1 ${field.value.includes(price) ? "shadow-md" : ""}`}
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

                  <Button type="submit" className="w-full relative overflow-hidden group" disabled={isLoading}>
                    <span className="relative z-10 flex items-center justify-center gap-2">
                      {isLoading ? (
                        <>
                          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                          Finding restaurants...
                        </>
                      ) : (
                        <>
                          <Utensils className="mr-2 h-4 w-4" />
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
  )
}

