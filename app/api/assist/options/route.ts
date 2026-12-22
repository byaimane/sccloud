import type { NextRequest } from "next/server"
import { requestDb, dbError } from "@/lib/member"
export async function GET(req: NextRequest) {
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const { data, error } = await auth.db.rpc("resumecraft_ai_options", { op: "options" })
  if (error) return dbError(error)
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } })
}
