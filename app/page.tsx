'use client'

import { Suspense, useEffect, useState } from "react"
import RestaurantRandomizer from "@/components/restaurant-randomizer"
import { Skeleton } from "@/components/ui/skeleton"
import { ThemeProvider } from "@/components/theme-provider"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Heart, ChevronDown, UserPlus, MessageSquare, Sun, Moon, Monitor } from "lucide-react"
import * as amplitude from '@amplitude/analytics-browser'
import { sessionReplayPlugin } from '@amplitude/plugin-session-replay-browser'
import DonationModal from "@/components/donation-modal"

export default function Home() {
  const [donationModalOpen, setDonationModalOpen] = useState(false)
  const { setTheme } = useTheme()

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

    // Check for donation success/cancel in URL params
    const params = new URLSearchParams(window.location.search)
    if (params.get('donation') === 'success') {
      // Store donation timestamp so we know when they last donated
      const LAST_DONATION_KEY = 'restaurant_randomizer_last_donation'
      localStorage.setItem(LAST_DONATION_KEY, Date.now().toString())
      // Clean up URL
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <main className="min-h-dvh bg-gradient-to-b from-background to-muted/50 py-6 px-4 sm:py-10 md:px-6">
        {/* Same width as the content below, so the buttons line up with the cards' edges */}
        <div className="mx-auto max-w-4xl">
          <div className="flex justify-between items-center mb-4">
            {/* Donate button on the left; 44px tall on phones for an easy tap */}
            <Button
              variant="outline"
              size="sm"
              className="h-11 gap-2 sm:h-9"
              onClick={() => setDonationModalOpen(true)}
            >
              <Heart className="h-4 w-4" aria-hidden="true" />
              Donate
            </Button>

            {/* Dropdown menu on the right */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-11 gap-1 sm:h-9">
                  Settings
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <a href="/signup" className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4" />
                    Sign Up
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Sun className="mr-2 h-4 w-4" />
                    <span>Color Theme</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem onClick={() => setTheme("light")}>
                      <Sun className="mr-2 h-4 w-4" />
                      <span>Light</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("dark")}>
                      <Moon className="mr-2 h-4 w-4" />
                      <span>Dark</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setTheme("system")}>
                      <Monitor className="mr-2 h-4 w-4" />
                      <span>System</span>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a 
                    href="https://forms.gle/AbDhueJGsPnYRfZm7" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-2"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Provide Feedback
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="text-center mb-8 sm:mb-10">
          <h1 className="text-4xl sm:text-5xl font-bold mb-3 text-balance bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Pick a Restaurant
          </h1>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto text-balance">
            Can't decide where to eat? Let us pick a great restaurant for you so you don't have to think.
          </p>
        </div>

        <Suspense fallback={<Skeleton className="w-full h-[600px] rounded-xl" />}>
          <RestaurantRandomizer onShowDonationModal={() => setDonationModalOpen(true)} />
        </Suspense>

        <DonationModal open={donationModalOpen} onOpenChange={setDonationModalOpen} />
      </main>
    </ThemeProvider>
  )
}

