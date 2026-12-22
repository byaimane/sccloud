import { NextRequest } from "next/server"
import { member, fail, admin, readyMethods } from "@/lib/member"
import { readJSON } from "@/lib/server"
import { live, stripeClient, prices } from "@/lib/billing"
import { paypal } from "@/lib/paypal"
export async function POST(req: NextRequest) {
  const origin = process.env.APP_URL,
    db = admin()
  if (!db || !origin) return fail("Checkout is not configured.", 503)
  const auth = await member(req)
  if (auth instanceof Response) return auth
  const { uid, profile } = auth
  const { plan, provider, yearly, coupon } = (await readJSON(req, 500)) || {}
  if (!["stripe", "paypal"].includes(provider) || !readyMethods().includes(provider))
    return fail("Method unavailable.")
  if (plan !== "portal" && !profile.methods.some((m) => m.id === provider))
    return fail("Method disabled.", 403)
  const url = origin + "/?account"
  try {
    const target = profile.plans.find((p) => p.id === plan)
    if (
      plan !== "portal" &&
      !(plan === "credits"
        ? profile.plan !== "free" && !profile.trial
        : (profile.plan === "free" || (profile.trial && ["pro", "premium"].includes(plan))) &&
          target &&
          target.id !== "free")
    )
      return fail("Check your current plan.")
    if (provider === "paypal") {
      if (plan !== "lifetime" || !target) return fail("PayPal supports Lifetime only.")
      const call = await paypal()
      const order = await call(
        "",
        {
          intent: "CAPTURE",
          purchase_units: [
            {
              custom_id: uid,
              description: target.name + " · ResumeCraft",
              amount: { currency_code: "USD", value: (target.price / 100).toFixed(2) },
            },
          ],
          payment_source: {
            paypal: {
              experience_context: {
                shipping_preference: "NO_SHIPPING",
                user_action: "PAY_NOW",
                return_url: url + "&paypal=1",
                cancel_url: url,
              },
            },
          },
        },
        crypto.randomUUID(),
      )
      const link = order.links?.find(
        (l: { rel: string }) => l.rel === "payer-action" || l.rel === "approve",
      )?.href
      if (
        !link ||
        new URL(link).origin !==
          (live ? "https://www.paypal.com" : "https://www.sandbox.paypal.com")
      )
        return fail("Checkout unavailable.", 502)
      return Response.json({ url: link })
    }
    const stripe = stripeClient()
    if (!stripe) return fail("Stripe is disabled.")
    const getCustomer = async (id?: string) => {
      const r = await db.rpc("resumecraft_service", { op: "customer", arg: { uid, customer: id } })
      if (r.error) throw Error()
      return r.data.customer as string | null
    }
    let customer = await getCustomer()
    if (!customer) {
      const created = await stripe.customers.create(
        { email: profile.email, metadata: { uid } },
        { idempotencyKey: "account-" + uid },
      )
      customer = await getCustomer(created.id)
    }
    if (!customer) return fail("Customer unavailable.")
    if (plan === "portal")
      return Response.json({
        url: (await stripe.billingPortal.sessions.create({ customer, return_url: url })).url,
      })
    if (plan === "credits" && !prices.credits) return fail("Credit packs unavailable.")
    const recurring = plan === "pro" || plan === "premium"
    const annual = recurring && yearly === true
    const metadata = { app: "resumecraft", plan }
    let discount: string | undefined
    if (coupon && recurring) {
      if (typeof coupon !== "string" || coupon.length > 24) return fail("Invalid coupon.")
      const { requestDb } = await import("@/lib/member")
      const authDb = requestDb(req)
      if (authDb instanceof Response) return authDb
      const { data: percent, error } = await authDb.db.rpc("resumecraft_studio", {
        op: "discount",
        a: { code: coupon },
      })
      if (error || !percent) return fail("Coupon unavailable or expired.")
      const created = await stripe.coupons.create({
        duration: "once",
        percent_off: percent,
        name: "ResumeCraft " + coupon.trim().toUpperCase(),
        max_redemptions: 1,
        redeem_by: Math.floor(Date.now() / 1000) + 86400,
      })
      discount = created.id
    }
    const line = target
      ? {
          price_data: {
            currency: "usd",
            unit_amount: target.price * (annual ? 10 : 1),
            product_data: { name: target.name + " · ResumeCraft" },
            ...(recurring
              ? { recurring: { interval: annual ? ("year" as const) : ("month" as const) } }
              : {}),
          },
          quantity: 1,
        }
      : { price: prices.credits, quantity: 1 }
    const session = await stripe.checkout.sessions.create({
      customer,
      metadata,
      line_items: [line],
      ...(discount ? { discounts: [{ coupon: discount }] } : {}),
      mode: recurring ? "subscription" : "payment",
      ...(recurring ? { subscription_data: { metadata } } : {}),
      success_url: url,
      cancel_url: url,
    })
    return Response.json({ url: session.url })
  } catch {
    return fail("Could not open checkout.", 502)
  }
}
