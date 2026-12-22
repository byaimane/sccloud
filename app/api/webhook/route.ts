import { NextRequest } from "next/server"
import { admin, fail } from "@/lib/member"
import { live as production, stripeClient } from "@/lib/billing"
export async function POST(req: NextRequest) {
  const db = admin(),
    stripe = stripeClient(),
    secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!db || !stripe || !secret) return fail("Disabled", 503)
  let event
  try {
    event = stripe.webhooks.constructEvent(
      await req.text(),
      req.headers.get("stripe-signature") || "",
      secret,
    )
  } catch {
    return fail("Invalid signature")
  }
  if (event.livemode !== production) return fail("Incorrect billing mode")
  const ok = Response.json({ ok: true })
  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object
    const { error } = await db.rpc("resumecraft_service", { op: "cancel", arg: { sub: sub.id } })
    return error ? fail("Retry", 500) : ok
  }
  let payment
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const s = event.data.object
    if (
      s.mode !== "payment" ||
      s.payment_status !== "paid" ||
      s.currency !== "usd" ||
      s.metadata?.app !== "resumecraft" ||
      !["credits", "lifetime"].includes(s.metadata.plan)
    )
      return ok
    payment = {
      customer: s.customer,
      ref: s.id,
      amount: s.amount_total,
      plan: s.metadata.plan,
      provider: "stripe",
    }
  } else if (event.type === "invoice.paid") {
    const inv = event.data.object
    const sub = inv.parent?.subscription_details?.subscription
    if (typeof sub !== "string" || inv.currency !== "usd" || inv.amount_paid <= 0) return ok
    const live = await stripe.subscriptions.retrieve(sub)
    const item = live.items.data[0]
    if (
      !item ||
      live.metadata.app !== "resumecraft" ||
      !["pro", "premium"].includes(live.metadata.plan) ||
      live.status !== "active" ||
      live.latest_invoice !== inv.id
    )
      return ok
    payment = {
      customer: inv.customer,
      ref: inv.id,
      amount: inv.amount_paid,
      plan: live.metadata.plan,
      cadence: item.price.recurring?.interval,
      provider: "stripe",
      sub,
      expires: item.current_period_end,
    }
  } else return ok
  const { error } = await db.rpc("resumecraft_service", { op: "settle", arg: payment })
  return error ? fail("Retry", 500) : ok
}
