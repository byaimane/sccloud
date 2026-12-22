import { NextRequest } from "next/server"
import { member, admin, fail, readyMethods } from "@/lib/member"
import { paypal } from "@/lib/paypal"
import { readJSON } from "@/lib/server"
export async function POST(req: NextRequest) {
  const db = admin()
  if (!db || !readyMethods().includes("paypal")) return fail("PayPal sandbox disabled.", 503)
  const auth = await member(req)
  if (auth instanceof Response) return auth
  const id = (await readJSON(req, 500))?.id
  if (typeof id !== "string" || !/^[A-Z0-9]{10,30}$/.test(id)) return fail("Invalid order.")
  try {
    const call = await paypal()
    let order = await call("/" + id)
    const unit = order.purchase_units?.[0]
    if (
      !unit ||
      unit.custom_id !== auth.uid ||
      order.purchase_units.length !== 1 ||
      order.intent !== "CAPTURE" ||
      unit.amount.currency_code !== "USD"
    )
      return fail("Order mismatch.", 403)
    const amount = Math.round(Number(unit.amount.value) * 100)
    if (order.status === "APPROVED") {
      const plan = auth.profile.plans.find((p) => p.id === "lifetime")
      if (
        auth.profile.plan !== "free" ||
        !auth.profile.methods.some((m) => m.id === "paypal") ||
        !plan ||
        amount !== plan.price
      )
        return fail("Offer changed. Please start checkout again.", 409)
      order = await call("/" + id + "/capture", {}, "capture-" + id)
    }
    const capture = order.purchase_units?.[0]?.payments?.captures?.[0]
    if (
      order.status !== "COMPLETED" ||
      !capture?.id ||
      capture.status !== "COMPLETED" ||
      capture.amount.currency_code !== "USD" ||
      Math.round(Number(capture.amount.value) * 100) !== amount
    )
      return fail("Payment is not complete.", 409)
    const { error } = await db.rpc("resumecraft_service", {
      op: "settle",
      arg: { uid: auth.uid, ref: "pp-" + capture.id, plan: "lifetime", amount, provider: "paypal" },
    })
    if (error) return fail("Payment recorded by provider. Retry confirmation.", 503)
    return Response.json({ ok: true })
  } catch {
    return fail("PayPal confirmation unavailable.", 502)
  }
}
