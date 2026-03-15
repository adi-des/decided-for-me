import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import Script from "next/script"
import Analytics from "@/components/analytics";

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Restaurant Randomizer",
  description: "Find your next favorite place to eat with just a few clicks",
  generator: 'v0.dev',
  icons: {
    icon: '/favicon.ico',
  },
  robots: "noindex",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-JH8Y7PGZFC"
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-JH8Y7PGZFC', {
            page_path: window.location.pathname,
          });
        `}
      </Script>
      <body className={inter.className}>
        <Analytics />
        {children}
        <Toaster />
      </body>
    </html>
  )
}