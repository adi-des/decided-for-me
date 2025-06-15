import { NextResponse } from "next/server"
import { MongoClient } from "mongodb"

const uri = process.env.MONGODB_URI || "mongodb://localhost:27017"
const client = new MongoClient(uri)

export async function POST(request: Request) {
  try {
    const body = await request.json()
    // Optionally validate body here

    await client.connect()
    const database = client.db("restaurant-randomizer")
    const searchQueries = database.collection("SearchQuery")

    await searchQueries.insertOne({
      ...body,
      createdAt: new Date(),
    })

    return NextResponse.json({ message: "Logged search query" }, { status: 201 })
  } catch (error) {
    console.error("Log search error:", error)
    return NextResponse.json({ message: "Failed to log search" }, { status: 400 })
  } finally {
    await client.close()
  }
} 