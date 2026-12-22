import { connection, fail } from "@/lib/member"
import { defaults } from "@/lib/console"
export const dynamic = "force-dynamic"
export async function GET() {
  const db = connection()
  if (!db) return Response.json({ plans: defaults, methods: [], source: "local" })
  const [{ data, error }, { data: brand }] = await Promise.all([
    db.rpc("resumecraft_catalog"),
    db.rpc("resumecraft_published", { op: "brand" }),
  ])
  return error
    ? fail("Catalog unavailable.", 503)
    : Response.json(
        { ...data, brand, source: "supabase" },
        { headers: { "Cache-Control": "no-store" } },
      )
}
