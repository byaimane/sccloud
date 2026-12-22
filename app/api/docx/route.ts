import { NextRequest } from "next/server"
import { permitted } from "@/lib/member"
import { readJSON, limited } from "@/lib/server"
import { schema } from "@/lib/resume"
import { word } from "@/lib/word"
export async function POST(req: NextRequest) {
  if (
    process.env.NEXT_PUBLIC_BILLING_LIVE !== "true" &&
    process.env.NEXT_PUBLIC_BILLING_TEST !== "true"
  )
    return new Response("Use local export", { status: 404 })
  if (limited(req, "word")) return new Response("Please try later.", { status: 429 })
  if (!(await permitted(req))) return new Response("Premium format", { status: 403 })
  const cv = schema.safeParse(await readJSON(req))
  if (!cv.success) return new Response("Check resume fields.", { status: 400 })
  const doc = await word(cv.data)
  return new Response(doc, { headers: { "content-type": doc.type, "cache-control": "no-store" } })
}
