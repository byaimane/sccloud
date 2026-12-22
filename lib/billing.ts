import Stripe from "stripe"
export function stripeTest() {
  const key =
    process.env.NEXT_PUBLIC_BILLING_TEST === "true" ? process.env.STRIPE_SECRET_KEY : undefined
  return key?.startsWith("sk_test_") ? new Stripe(key) : null
}
export const prices = {
  credits: process.env.STRIPE_CREDITS_PRICE,
}
