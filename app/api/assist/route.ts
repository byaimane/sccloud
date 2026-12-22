import { NextRequest } from "next/server"
import { z } from "zod"
import { fail, requestDb } from "@/lib/member"
import { readJSON, limited } from "@/lib/server"
import { tasks } from "@/lib/ai"
export const maxDuration = 55
const input = z.object({
  id: z.uuid(),
  version: z.uuid(),
  consent: z.literal(true),
  fallback: z.object({ id: z.uuid(), version: z.uuid() }).optional(),
  language: z
    .enum(["English", "French", "Arabic", "Spanish", "German", "Portuguese", "Italian"])
    .optional(),
  task: z.enum(tasks).exclude(["Job match"]),
  resume: z.string().max(12000),
  original: z.string().max(5000),
  job: z.string().max(5000),
})
export async function POST(req: NextRequest) {
  if (limited(req, "ai", 12)) return fail("Try again in a minute.", 429)
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const data = input.safeParse(await readJSON(req, 95000))
  if (!data.success) return fail("Check model selection, consent and input length.")
  try {
    const response = await fetch(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/functions/v1/resumecraft-ai",
      {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(48000),
        headers: {
          "Content-Type": "application/json",
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          Authorization: "Bearer " + auth.token,
        },
        body: JSON.stringify(data.data),
      },
    )
    const result = await response.json()
    if (!response.ok) return fail(result.error || "AI service unavailable.", response.status)
    return Response.json(
      { text: result.text, credits: result.credits, backup: result.backup },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch {
    return fail("The assistant could not connect. Refresh your balance before retrying.", 503)
  }
}
