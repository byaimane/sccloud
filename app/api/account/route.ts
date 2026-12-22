import { NextRequest } from "next/server"
import { requestDb, dbError, readyMethods, fail } from "@/lib/member"
import { readJSON } from "@/lib/server"
import { schema } from "@/lib/resume"
import { stripeClient } from "@/lib/billing"
import type { Gateway } from "@/lib/console"
export async function POST(req: NextRequest) {
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const body = await readJSON(req)
  if (!["save", "remove", "delete", "status", "bank"].includes(body?.action))
    return fail("Unknown action.")
  if (body.action === "save") {
    const cv = schema.safeParse(body.cv)
    if (!cv.success) return fail("Invalid resume.")
    body.cv = cv.data
  }
  const ready = readyMethods()
  if (body.action === "bank" && !ready.includes("bank"))
    return fail("Test transfers are disabled.", 403)
  const { data, error } = await auth.db.rpc("resumecraft_request", { op: body.action, arg: body })
  if (error) return dbError(error)
  return Response.json(
    {
      ...data,
      methods: (data.methods || []).filter((m: Gateway) => ready.includes(m.id)),
      portal: !!stripeClient(),
      pack: !!process.env.STRIPE_CREDITS_PRICE,
    },
    { headers: { "cache-control": "private, no-store" } },
  )
}
