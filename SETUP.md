# Restaurant Discovery Tool - Setup Guide

## Google Maps API Configuration

To use this Restaurant Discovery Tool, you need to set up a Google Maps API key with the **New Google Places API**.

### Step 1: Get a Google Maps API Key

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Go to "APIs & Services" > "Credentials"
4. Click "Create Credentials" > "API Key"
5. Copy your API key

### Step 2: Enable Required APIs

Make sure the following APIs are enabled in your Google Cloud project:

- **Places API (New)** - This is the main API for restaurant search, autocomplete, and details
  - Look for "Places API (New)" in the API Library
  - **DO NOT** enable the legacy "Places API" - the new version works independently
- **Geocoding API** - For address to coordinates conversion (fallback)

**Important:** You only need the **New Places API** enabled. The legacy "Places API" is not required and can remain disabled.

### Step 3: Set Environment Variable

Copy `.env.example` to `.env.local` in your project root and fill in the values:

```bash
GOOGLE_MAPS_API_KEY=your_actual_api_key_here
```

**Never prefix the key with `NEXT_PUBLIC_`.** Next.js copies `NEXT_PUBLIC_` values into the JavaScript sent to every browser, where anyone can read the key and spend against your billing account. Only the server reads this key: the browser talks to the app's own `/api` routes, never to Google directly.

### Step 4: Set up Billing

The New Google Places API requires billing to be enabled:

1. Go to **Billing** in your Google Cloud Console
2. Add a payment method
3. Enable billing for your project

### Step 5: Restrict Your API Key and Cap Spending

The key is used from the server, so "HTTP referrers" restrictions do not apply (server requests send no referrer and would be rejected). Instead:

1. Go to "APIs & Services" > "Credentials" and click on your API key
2. Under "API restrictions", select "Restrict key" and choose only **Places API (New)** and **Geocoding API**
3. Under "APIs & Services" > each enabled API > "Quotas", set a per-day request cap you are comfortable paying for
4. Under "Billing" > "Budgets & alerts", add a monthly budget with email alerts

The app's API routes also rate limit each visitor, but that limit is per server instance; the Google quotas above are the hard ceiling.

## Testing

1. Start the development server: `npm run dev`
2. Enter a location in the search form
3. You should see autocomplete suggestions appear
4. Select a location and search for restaurants

## New Features vs Legacy

This implementation uses the **New Google Places API** which provides:

- ✅ Better autocomplete with structured responses
- ✅ More accurate place details
- ✅ Session token support for billing optimization  
- ✅ Modern REST API endpoints
- ✅ Works without the legacy Places API

The autocomplete component now makes direct API calls to the New Places API instead of using the legacy JavaScript library.

## API Endpoints Used

- **Autocomplete**: `https://places.googleapis.com/v1/places:autocomplete`
- **Place Details**: `https://places.googleapis.com/v1/{place_id}`
- **Text Search**: `https://places.googleapis.com/v1/places:searchText`
- **Place Photos**: `https://places.googleapis.com/v1/{photo_name}/media`

### Features Implemented

✅ **Location-based Search**: Users enter their location with Google Places autocomplete  
✅ **Locate Me Button**: Automatic location detection  
✅ **Filter-based Preferences**: Distance, rating, food type, and price range  
✅ **Random Restaurant Selection**: Picks restaurants matching criteria  
✅ **Restaurant Details**: Photos, ratings, reviews, hours, and contact info  
✅ **Distance Filter**: 500m to 10km (default 500m)  
✅ **Rating Filter**: 3-5 stars (default 3.5)  
✅ **Food Type Filter**: All, Asian, or Western  
✅ **Price Range Filter**: Default $ and $$  

### Running the App

```bash
npm install
npm run dev
```

The app will be available at `http://localhost:3000`

### Architecture

- **Frontend**: Next.js 15 with TypeScript and Tailwind CSS
- **API Routes**: Server-side Google Places API integration
- **Google Maps**: New Places API for search, photos, and autocomplete
- **UI Components**: Shadcn/ui for modern, accessible components 