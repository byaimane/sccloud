import { connection, fail } from "@/lib/member"
import { defaults } from "@/lib/console"
export const dynamic = "force-dynamic"
export async function GET() {
  const db = connection()
  if (!db) return Response.json({ plans: defaults, methods: [], source: "local" })
  const { data, error } = await db.rpc("resumecraft_catalog")
  return error
    ? fail("Catalog unavailable.", 503)
    : Response.json({ ...data, source: "supabase" }, { headers: { "Cache-Control": "no-store" } })
}
