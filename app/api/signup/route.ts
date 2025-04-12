import { NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import { z } from "zod"

// Define validation schema
const signupSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
})

// MongoDB connection URI
const uri = process.env.MONGODB_URI || "mongodb://localhost:27017"
const client = new MongoClient(uri)

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const validatedData = signupSchema.parse(body)

    // Connect to MongoDB
    await client.connect()
    const database = client.db("restaurant-randomizer")
    const users = database.collection("users")

    // Check if user already exists
    const existingUser = await users.findOne({ email: validatedData.email })
    if (existingUser) {
      return NextResponse.json(
        { message: "User with this email already exists" },
        { status: 400 }
      )
    }

    // Insert new user
    await users.insertOne({
      name: validatedData.name,
      email: validatedData.email,
      createdAt: new Date(),
    })

    return NextResponse.json(
      { message: "Signup successful" },
      { status: 201 }
    )
  } catch (error) {
    console.error("Signup error:", error)
    return NextResponse.json(
      { message: "Failed to sign up user" },
      { status: 400 }
    )
  } finally {
    // Close MongoDB connection
    await client.close()
  }
} 