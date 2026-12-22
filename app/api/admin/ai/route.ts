import type { NextRequest } from "next/server"
import { z } from "zod"
import { modelConfig } from "@/lib/ai"
import { requestDb, dbError, fail } from "@/lib/member"
import { readJSON } from "@/lib/server"

const cfg = modelConfig.extend({
  key: z
    .string()
    .trim()
    .regex(/^[!-~]{8,2048}$/)
    .optional(),
})
const change = z.discriminatedUnion("op", [
  z.object({ op: z.literal("admin") }),
  z.object({ op: z.literal("save"), cfg }),
  z.object({ op: z.literal("remove"), cfg: z.object({ id: z.uuid(), version: z.uuid() }) }),
])
export async function POST(req: NextRequest) {
  const auth = requestDb(req)
  if (auth instanceof Response) return auth
  const result = change.safeParse(await readJSON(req, 6000))
  if (!result.success) return fail("Check the model, plans, credit cost and API key format.")
  const body = result.data
  if (body.op === "save" && !body.cfg.id && !body.cfg.key) return fail("An API key is required.")
  const { data, error } = await auth.db.rpc("resumecraft_ai_options", {
    op: body.op,
    cfg: body.op === "admin" ? {} : body.cfg,
  })
  if (error) {
    if (error.code === "23505")
      return fail("This model already exists. Edit the existing configuration.", 409)
    if (error.message === "Refresh the provider list")
      return fail("This configuration changed. Refresh the page before editing.", 409)
    return dbError(error)
  }
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } })
}
