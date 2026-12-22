import { NextRequest } from "next/server"
import { requestDb, dbError, fail } from "@/lib/member"
import { readJSON } from "@/lib/server"
import { schema } from "@/lib/resume"
export async function POST(req: NextRequest) {
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const { op, a = {} } = (await readJSON(req, 1160000)) || {}
  if (typeof op !== "string" || !a || typeof a !== "object") return fail("Invalid action.")
  if (op === "share" && (!schema.safeParse(a.payload).success || a.consent !== true))
    return fail("Review the resume before publishing.")
  const { data, error } = await auth.db.rpc("resumecraft_studio", { op, a })
  if (error) {
    if (error.code === "PGRST202")
      return fail("The career tools database update is pending. Please try again later.", 503)
    if (
      [
        "Trial unavailable",
        "Referral unavailable",
        "Premium required",
        "Ticket limit reached",
        "Revoke an existing link first",
      ].includes(error.message)
    )
      return fail(error.message, 409)
    if (error.code.startsWith("23") || error.code.startsWith("22"))
      return fail("Check your entries and try again.", 400)
    return dbError(error)
  }
  return Response.json(
    op === "admin"
      ? {
          ...data,
          mailReady: !!(
            process.env.RESEND_API_KEY &&
            process.env.CAMPAIGN_FROM &&
            process.env.SUPABASE_SECRET_KEY &&
            process.env.APP_URL?.startsWith("https://")
          ),
        }
      : data,
    { headers: { "cache-control": "private, no-store" } },
  )
}
