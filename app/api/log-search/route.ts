import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/lib/server/mongodb"
import { guardRequest } from "@/lib/server/request-guard"

// Only these fields are stored; anything else in the body is dropped.
const logSearchSchema = z.object({
  maxDistance: z.number().min(0).max(50),
  minRating: z.number().min(0).max(5),
  foodType: z.enum(["any", "asian", "western"]),
  priceRange: z.array(z.number().int().min(1).max(4)).max(4),
  openNow: z.boolean(),
})

export async function POST(request: Request) {
  const refused = guardRequest(request, "log-search", 20)
  if (refused) return refused

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: "Invalid search log" }, { status: 400 })
  }

  const parsed = logSearchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid search log" }, { status: 400 })
  }

  try {
    const db = await getDb()
    await db.collection("SearchQuery").insertOne({
      ...parsed.data,
      createdAt: new Date(),
    })
    return NextResponse.json({ message: "Logged search query" }, { status: 201 })
  } catch (error) {
    console.error("Log search error:", error)
    return NextResponse.json({ message: "Failed to log search" }, { status: 500 })
  }
}
