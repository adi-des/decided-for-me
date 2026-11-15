import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/lib/server/mongodb"
import { guardRequest } from "@/lib/server/request-guard"

// Define validation schema
const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
})

export async function POST(request: Request) {
  const refused = guardRequest(request, "signup", 5)
  if (refused) return refused

  let validatedData: z.infer<typeof signupSchema>
  try {
    validatedData = signupSchema.parse(await request.json())
  } catch {
    return NextResponse.json({ message: "Invalid sign-up details" }, { status: 400 })
  }

  try {
    const users = (await getDb()).collection("users")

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
      { status: 500 }
    )
  }
}
