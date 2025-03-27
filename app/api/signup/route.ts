import { NextResponse } from "next/server"
import { z } from "zod"

// Define validation schema
const signupSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
})

export async function POST(request: Request) {
  try {
    // Parse and validate the request body
    const body = await request.json()
    const validatedData = signupSchema.parse(body)

    // Here you would connect to your database and store the user
    // Example with a database client (you'd need to implement this)
    // const db = await connectToDatabase()
    // await db.collection('users').insertOne({
    //   name: validatedData.name,
    //   email: validatedData.email,
    //   createdAt: new Date(),
    // })

    // For now, just log the data
    console.log("User signup:", validatedData)

    // Return success response
    return NextResponse.json(
      { message: "Signup successful" },
      { status: 201 }
    )
  } catch (error) {
    console.error("Signup error:", error)
    
    // Return error response
    return NextResponse.json(
      { message: "Failed to sign up user" },
      { status: 400 }
    )
  }
} 