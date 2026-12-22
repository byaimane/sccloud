import { NextRequest } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { limited } from "./server"
import type { Provider, Plan, Gateway } from "./console"

export const fail = (error: string, status = 400) => Response.json({ error }, { status })
export function connection(token?: string, service = false) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = service ? process.env.SUPABASE_SECRET_KEY : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      headers: token ? { Authorization: "Bearer " + token } : {},
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
    },
  })
}
export function admin() {
  return connection(undefined, true)
}
export function requestDb(req: NextRequest) {
  if (limited(req, "accounts", 60)) return fail("Try again in a minute.", 429)
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return fail("Sign in first.", 401)
  const db = connection(token)
  if (!db) return fail("Cloud accounts disabled.", 503)
  return { db, token }
}
export function dbError(e: { message: string; code: string }) {
  const known = [
    "Admin access required",
    "A verified email is required",
    "Cloud access suspended",
    "Free template required",
    "Draft limit reached",
    "Account not eligible for upgrade",
    "Managed account",
    "Cannot suspend yourself",
    "No pending transfer",
    "Bank unavailable",
    "Member not found or managed subscription",
  ]
  if (known.includes(e.message)) return fail(e.message, e.code === "42501" ? 403 : 409)
  if (e.code === "PGRST301" || e.code === "PGRST303") return fail("Please sign in again.", 401)
  return fail("Unable to complete this database request. Check the connection and try again.", 503)
}
export type Profile = {
  email: string
  admin: boolean
  credits: number
  plan: string
  plans: Plan[]
  methods: Gateway[]
  managed: boolean
  trial?: boolean
}
export async function member(req: NextRequest) {
  const client = requestDb(req)
  if (client instanceof Response) return client
  const { db, token } = client
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token)
  if (error || !user) return fail("Sign in again.", 401)
  const profile = await db.rpc("resumecraft_request", { op: "profile" })
  if (profile.error) return dbError(profile.error)
  return { uid: user.id, user, profile: profile.data as Profile }
}
export function readyMethods(): Provider[] {
  const env = process.env
  const live = process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
  if (live && !env.APP_URL?.startsWith("https://")) return []
  if (!live && env.NEXT_PUBLIC_BILLING_TEST !== "true")
    return env.RESUMECRAFT_BANK_TEST === "true" ? ["bank"] : []
  const ready: Provider[] = ["bank"]
  if (env.APP_URL && env.SUPABASE_SECRET_KEY) {
    if (
      env.STRIPE_SECRET_KEY?.startsWith(live ? "sk_live_" : "sk_test_") &&
      env.STRIPE_WEBHOOK_SECRET
    )
      ready.push("stripe")
    if (env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) ready.push("paypal")
  }
  return ready
}
export async function permitted(req: NextRequest, template?: string) {
  if (
    (process.env.NEXT_PUBLIC_BILLING_LIVE !== "true" &&
      process.env.NEXT_PUBLIC_BILLING_TEST !== "true") ||
    (template && ["Modern", "Minimalist", "ATS"].includes(template))
  )
    return true
  const auth = await member(req)
  return !(auth instanceof Response) && auth.profile.plan !== "free"
}
