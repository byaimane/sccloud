import Stripe from "stripe"
export const live = process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY
  if (live && !process.env.APP_URL?.startsWith("https://")) return null
  if (!live && process.env.NEXT_PUBLIC_BILLING_TEST !== "true") return null
  return key?.startsWith(live ? "sk_live_" : "sk_test_") ? new Stripe(key) : null
}
export const prices = { credits: process.env.STRIPE_CREDITS_PRICE }
