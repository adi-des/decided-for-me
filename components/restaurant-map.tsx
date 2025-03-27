"use client"

import { useEffect, useRef } from "react"
import { Navigation } from "lucide-react"

interface RestaurantMapProps {
  restaurantLocation: { lat: number; lng: number }
  userLocation: { lat: number; lng: number }
}

export default function RestaurantMap({ restaurantLocation, userLocation }: RestaurantMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!mapRef.current) return

    // In a real app, this would use Google Maps or another mapping API
    // For this demo, we'll create a simple canvas-based map
    const canvas = document.createElement("canvas")
    canvas.width = mapRef.current.clientWidth
    canvas.height = mapRef.current.clientHeight
    mapRef.current.innerHTML = ""
    mapRef.current.appendChild(canvas)

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Draw a simple map background
    const isDarkMode = document.documentElement.classList.contains("dark")

    // Set colors based on theme
    const bgColor = isDarkMode ? "#1a1a1a" : "#f5f5f5"
    const roadColor = isDarkMode ? "#333333" : "#dddddd"
    const waterColor = isDarkMode ? "#152238" : "#cce5ff"
    const parkColor = isDarkMode ? "#1e3a1e" : "#d8f3d8"
    const textColor = isDarkMode ? "#ffffff" : "#000000"

    // Draw background
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Draw some "water" features
    ctx.fillStyle = waterColor
    ctx.beginPath()
    ctx.ellipse(canvas.width * 0.2, canvas.height * 0.3, 40, 30, 0, 0, Math.PI * 2)
    ctx.fill()

    // Draw some "park" areas
    ctx.fillStyle = parkColor
    ctx.beginPath()
    ctx.rect(canvas.width * 0.6, canvas.height * 0.7, 60, 40)
    ctx.fill()

    ctx.beginPath()
    ctx.ellipse(canvas.width * 0.8, canvas.height * 0.2, 30, 30, 0, 0, Math.PI * 2)
    ctx.fill()

    // Draw "roads"
    ctx.strokeStyle = roadColor
    ctx.lineWidth = 4

    // Main roads
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(0, (canvas.height * (i + 1)) / 4)
      ctx.lineTo(canvas.width, (canvas.height * (i + 1)) / 4)
      ctx.stroke()
    }

    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo((canvas.width * (i + 1)) / 4, 0)
      ctx.lineTo((canvas.width * (i + 1)) / 4, canvas.height)
      ctx.stroke()
    }

    // Secondary roads
    ctx.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      if (i % 2 !== 0) continue // Skip every other one
      ctx.beginPath()
      ctx.moveTo(0, (canvas.height * (i + 1)) / 8)
      ctx.lineTo(canvas.width, (canvas.height * (i + 1)) / 8)
      ctx.stroke()
    }

    for (let i = 0; i < 6; i++) {
      if (i % 2 !== 0) continue // Skip every other one
      ctx.beginPath()
      ctx.moveTo((canvas.width * (i + 1)) / 8, 0)
      ctx.lineTo((canvas.width * (i + 1)) / 8, canvas.height)
      ctx.stroke()
    }

    // Calculate positions (simplified for demo)
    const userX = canvas.width * 0.3
    const userY = canvas.height * 0.6

    const restaurantX = canvas.width * 0.7
    const restaurantY = canvas.height * 0.4

    // Draw path between user and restaurant
    ctx.strokeStyle = "#3b82f6"
    ctx.lineWidth = 3
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(userX, userY)

    // Create a slightly curved path for visual interest
    const controlX = (userX + restaurantX) / 2 + 20
    const controlY = (userY + restaurantY) / 2 - 20
    ctx.quadraticCurveTo(controlX, controlY, restaurantX, restaurantY)
    ctx.stroke()
    ctx.setLineDash([])

    // Draw user location with a pulsing effect
    const drawUserLocation = () => {
      // Clear previous drawing
      ctx.clearRect(userX - 15, userY - 15, 30, 30)

      // Draw outer circle with pulse effect
      const now = Date.now()
      const pulseSize = 3 * Math.sin(now / 200) + 10

      ctx.fillStyle = "rgba(59, 130, 246, 0.3)"
      ctx.beginPath()
      ctx.arc(userX, userY, pulseSize, 0, Math.PI * 2)
      ctx.fill()

      // Draw user location
      ctx.fillStyle = "#3b82f6"
      ctx.beginPath()
      ctx.arc(userX, userY, 6, 0, Math.PI * 2)
      ctx.fill()

      // Draw user location dot
      ctx.fillStyle = "#ffffff"
      ctx.beginPath()
      ctx.arc(userX, userY, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Draw restaurant location
    ctx.fillStyle = "#ef4444"
    ctx.beginPath()
    ctx.arc(restaurantX, restaurantY, 8, 0, Math.PI * 2)
    ctx.fill()

    // Draw restaurant icon
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(restaurantX - 3, restaurantY - 3, 6, 6)

    // Add labels
    ctx.fillStyle = textColor
    ctx.font = "12px sans-serif"
    ctx.fillText("You", userX - 10, userY + 20)
    ctx.fillText("Restaurant", restaurantX - 30, restaurantY + 20)

    // Calculate distance (in a real app, this would be actual distance)
    const distance =
      Math.sqrt(
        Math.pow(restaurantLocation.lat - userLocation.lat, 2) + Math.pow(restaurantLocation.lng - userLocation.lng, 2),
      ) * 69 // Rough miles conversion

    ctx.fillStyle = textColor
    ctx.font = "14px sans-serif"
    ctx.fillText(`Distance: ${distance.toFixed(1)} miles`, canvas.width / 2 - 50, 20)

    // Add some street names
    ctx.font = "10px sans-serif"
    ctx.fillText("Main St", 10, canvas.height / 4)
    ctx.fillText("Oak Ave", 10, canvas.height / 2)
    ctx.fillText("Pine Rd", 10, (canvas.height * 3) / 4)

    ctx.fillText("1st Ave", canvas.width / 4, 15)
    ctx.fillText("2nd Ave", canvas.width / 2, 15)
    ctx.fillText("3rd Ave", (canvas.width * 3) / 4, 15)

    // Animate the user location with a pulsing effect
    const animationInterval = setInterval(drawUserLocation, 100)

    return () => {
      clearInterval(animationInterval)
    }
  }, [restaurantLocation, userLocation])

  return (
    <div ref={mapRef} className="w-full h-full bg-muted flex items-center justify-center relative">
      <div className="absolute inset-0 flex items-center justify-center animate-pulse">
        <Navigation className="h-8 w-8 text-muted-foreground" />
      </div>
    </div>
  )
}

