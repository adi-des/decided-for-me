'use client'

import { Suspense, useEffect } from "react"
import RestaurantRandomizer from "@/components/restaurant-randomizer"
import { Skeleton } from "@/components/ui/skeleton"
import { ThemeProvider } from "@/components/theme-provider"
import { ModeToggle } from "@/components/mode-toggle"
import { Button } from "@/components/ui/button"
import { Heart, LogIn, UserPlus } from "lucide-react"
import * as amplitude from '@amplitude/analytics-browser'
import { sessionReplayPlugin } from '@amplitude/plugin-session-replay-browser'

export default function Home() {
  useEffect(() => {
    // Initialize Amplitude only on the client side
    if (typeof window !== 'undefined') {
      const sessionReplayTracking = sessionReplayPlugin({
        sampleRate: 1,
      })
      // Per Amplitude docs, install the plugin BEFORE initializing the SDK
      amplitude.add(sessionReplayTracking)
      amplitude.init('ed45b5039631f42d94ae06695ef51797')
    }
  }, [])

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <main className="min-h-screen bg-gradient-to-b from-background to-muted/50 py-10 px-4 md:px-6">
        <div className="container mx-auto max-w-6xl">
          <div className="flex justify-between items-center mb-4">
            {/* <Button variant="outline" size="sm" className="gap-2">
              <Heart className="h-4 w-4" />
              Donate
            </Button>
            <Button variant="outline" size="sm" className="gap-2">
              <LogIn className="h-4 w-4" />
              Login
            </Button>*/}
            <Button variant="outline" size="sm" className="gap-2" asChild>
              <a href="/signup">
                <UserPlus className="h-4 w-4" />
                Sign Up
              </a>
            </Button>
            <Button variant="outline" size="sm" className="gap-2" asChild>
              <a href="https://forms.gle/AbDhueJGsPnYRfZm7" target="_blank" rel="noopener noreferrer">
                Provide Feedback
              </a>
            </Button>
          </div>
          <ModeToggle />
        </div>

        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold mb-3 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Pick a Restaurant
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Can't decide where to eat? Let us pick a great restaurant for you so you don't have to think.
          </p>
        </div>

        <Suspense fallback={<Skeleton className="w-full h-[600px] rounded-xl" />}>
          <RestaurantRandomizer />
        </Suspense>
      </main>
    </ThemeProvider>
  )
}

