import { NextRequest } from "next/server"
import { requestDb, dbError, readyMethods, fail } from "@/lib/member"
import { changeSchema } from "@/lib/console"
import { readJSON } from "@/lib/server"
export async function POST(req: NextRequest) {
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const body = await readJSON(req, 8000)
  if (!body) return fail("Invalid request.")
  const change = changeSchema.safeParse(body)
  if (body.kind !== "read" && !change.success) return fail("Check the fields and try again.")
  const { data, error } = await auth.db.rpc("resumecraft_request", {
    op: change.success ? "change" : "admin",
    arg: change.data || {},
  })
  if (error) return dbError(error)
  return Response.json(
    { data, ready: readyMethods() },
    { headers: { "cache-control": "private, no-store" } },
  )
}
