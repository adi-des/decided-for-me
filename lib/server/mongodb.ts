import "server-only"
import { MongoClient, type Db } from "mongodb"

const DB_NAME = "restaurant-randomizer"

// One client per server process, shared by every request. Requests must never
// close it: closing a shared client breaks queries other requests have in flight.
// Kept on globalThis so dev hot reloads reuse it instead of leaking connections.
const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>
}

export async function getDb(): Promise<Db> {
  if (!globalForMongo._mongoClientPromise) {
    const uri = process.env.MONGODB_URI || "mongodb://localhost:27017"
    globalForMongo._mongoClientPromise = new MongoClient(uri).connect().catch((error) => {
      // Let the next request try again instead of caching the failure.
      globalForMongo._mongoClientPromise = undefined
      throw error
    })
  }
  const client = await globalForMongo._mongoClientPromise
  return client.db(DB_NAME)
}
