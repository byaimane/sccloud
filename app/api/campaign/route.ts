import { NextRequest } from "next/server"
import { admin, connection, member, fail } from "@/lib/member"
import { readJSON } from "@/lib/server"
import { z } from "zod"
export async function POST(req: NextRequest) {
  const { token, id, confirm } = (await readJSON(req, 1024)) || {}
  if (z.uuid().safeParse(token).success) {
    const r = await connection()?.rpc("resumecraft_optout", { token })
    return r && !r.error ? Response.json({ ok: true }) : fail("Please retry.", 503)
  }
  const auth = await member(req)
  if (auth instanceof Response) return auth
  if (!auth.profile.admin || confirm !== true || !z.uuid().safeParse(id).success)
    return fail("Admin confirmation required.", 403)
  const db = admin(),
    { RESEND_API_KEY, CAMPAIGN_FROM, APP_URL } = process.env
  if (!db || !RESEND_API_KEY || !CAMPAIGN_FROM || !APP_URL?.startsWith("https://"))
    return fail("Configure email delivery first.", 503)
  const { data, error } = await db.rpc("resumecraft_mail", { batch: id })
  if (error || !data) return fail("Campaign unavailable.")
  if (!data.audience.length) return Response.json({ sent: 0 })
  const messages = data.audience.map((person: { email: string; unsubscribe: string }) => ({
    from: CAMPAIGN_FROM,
    to: [person.email],
    subject: data.title.replace(/[\r\n]/g, " "),
    text:
      data.body +
      "\n\nUnsubscribe from these updates\n" +
      APP_URL +
      "/unsubscribe?token=" +
      person.unsubscribe,
  }))
  try {
    const sent = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": id + "-" + data.audience[0].id,
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(15000),
    })
    if (!sent.ok || (await sent.json()).data?.length !== messages.length)
      return fail(
        "Delivery could not be confirmed. Review the email provider log before retrying.",
        502,
      )
    for (const person of data.audience) {
      const receipt = await db.rpc("resumecraft_mail", { batch: id, recipient: person.id })
      if (receipt.error)
        return fail("Batch accepted. Review delivery records before retrying.", 502)
    }
    return Response.json({ sent: messages.length })
  } catch {
    return fail("Check delivery status before retrying.", 502)
  }
}
