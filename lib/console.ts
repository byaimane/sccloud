import { z } from "zod"

export const tiers = ["free", "pro", "premium", "lifetime"] as const
export const providers = ["stripe", "paypal", "bank"] as const
export type Tier = (typeof tiers)[number]
export type Provider = (typeof providers)[number]
export const names = { paypal: "PayPal", stripe: "Stripe", bank: "Bank transfer" }
export const period = { free: "Free", pro: "Monthly", premium: "Monthly", lifetime: "One-time" }
const label = z.string().trim().min(1).max(60)
export const planSchema = z
  .object({
    id: z.enum(tiers),
    name: label,
    price: z.number().int().min(0).max(1000000),
    credits: z.number().int().min(0).max(1000000),
    limit: z.number().int().min(0).max(10000),
    enabled: z.boolean(),
  })
  .refine(
    (p) => (p.id === "free" ? p.price === 0 && p.enabled : p.price >= 100),
    "Paid plans start at $1. Free must stay enabled.",
  )
export const gatewaySchema = z
  .object({
    id: z.enum(providers),
    label,
    enabled: z.boolean(),
    instructions: z.string().trim().max(480),
  })
  .refine(
    (m) => m.id !== "bank" || !m.enabled || m.instructions.length > 0,
    "Provide transfer instructions.",
  )
export const userSchema = z.object({
  id: z.string().min(1).max(64),
  name: label,
  plan: z.enum(tiers),
  credits: z.number().int().min(0).max(1000000),
  suspended: z.boolean(),
})
export const changeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("plan"), item: planSchema }),
  z.object({ kind: z.literal("method"), item: gatewaySchema }),
  z.object({ kind: z.literal("user"), item: userSchema }),
  z.object({
    kind: z.literal("transfer"),
    item: z.object({ id: z.string().max(100), approved: z.boolean() }),
  }),
])
export type Change = z.infer<typeof changeSchema>
export type Plan = z.infer<typeof planSchema>
export type Gateway = z.infer<typeof gatewaySchema>
export type Member = z.infer<typeof userSchema> & {
  email: string
  joined: string
  used: number
  managed?: boolean
  trial?: boolean
}
export type Payment = {
  id: string
  owner: string
  provider: Provider
  amount: number
  at: string
  plan: Tier | "credits"
  status: "Paid" | "Pending" | "Declined"
}
export type Event = { title: string; at: string; actor: string }
export type Catalog = { plans: Plan[]; methods: Gateway[] }
export type Snapshot = Catalog & {
  users: Member[]
  payments: Payment[]
  events: Event[]
  email: string
}
export const defaults: Plan[] = [
  { id: "free", name: "Free", price: 0, credits: 3, limit: 1, enabled: true },
  { id: "pro", name: "Pro", price: 999, credits: 100, limit: 10, enabled: true },
  { id: "premium", name: "Premium", price: 1999, credits: 300, limit: 0, enabled: true },
  { id: "lifetime", name: "Lifetime", price: 2999, credits: 100, limit: 0, enabled: true },
]
export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n / 100)
export const price = (p: Plan) =>
  p.id === "free"
    ? "$0"
    : money(p.price) + (["pro", "premium"].includes(p.id) ? " / month" : " once")
export const describe = (p: Plan) => [
  p.id === "free" ? "3 cloud templates" : "All 12 templates",
  p.limit ? p.limit + " cloud resume" + (p.limit > 1 ? "s" : "") : "Unlimited cloud drafts",
  p.credits + (["pro", "premium"].includes(p.id) ? " monthly" : " one-time") + " AI credits",
  ...(p.id === "free"
    ? []
    : ["AI cover letters", ...(p.id === "pro" ? [] : ["Interview practice & portfolio"])]),
]
export const newMethod = (id: Provider): Gateway => ({
  id,
  label: names[id],
  enabled: true,
  instructions: "",
})
export const configured = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)
export const demoKey = "resumecraft:admin-demo:v3"
export const methodInfo = {
  stripe: "Cards and recurring subscriptions",
  paypal: "PayPal wallet for one-time purchases",
  bank: "One-time transfers with manual review",
}
export const isoDay = (n: number) => new Date(Date.now() - n * 86400000).toISOString()

export function demoData(): Snapshot {
  const first = [
    "Maya",
    "Leo",
    "Amelia",
    "Daniel",
    "Sofia",
    "Julian",
    "Chloe",
    "Olivia",
    "Nora",
    "Ethan",
    "Priya",
    "Marco",
    "Clara",
    "Theo",
    "Oliver",
    "James",
    "Evelyn",
    "Alex",
    "Zoe",
    "Hugo",
  ]
  const last = [
    "Chen",
    "Brooks",
    "Vega",
    "Jones",
    "Silva",
    "Anders",
    "Kim",
    "Reed",
    "Patel",
    "Ortiz",
    "Ali",
    "Fernandez",
    "Singh",
    "Blake",
    "Martin",
    "Khan",
    "Green",
    "Smith",
    "Tan",
    "Rossi",
  ]
  const users: Member[] = Array.from({ length: 268 }, (_, i) => {
    const name = first[i % 20] + " " + last[((i % 20) + Math.floor(i / 20)) % 20]
    const plan: Tier = i % 7 === 0 ? "lifetime" : i % 7 < 4 ? "pro" : "free"
    const credits = plan === "free" ? 3 : 100,
      used = (13 * i) % credits
    return {
      id: String(i + 1),
      name,
      email: name.toLowerCase().replace(" ", ".") + "@example.com",
      plan,
      credits: credits - used,
      used,
      suspended: i % 61 === 60,
      joined: isoDay(i * 0.37),
    }
  })
  const payments: Payment[] = users
    .filter((u) => u.plan !== "free")
    .map((u, i) => ({
      id: "RC-" + (4381 - i),
      owner: u.id,
      provider: u.plan === "pro" ? "stripe" : i % 3 === 2 ? "bank" : "paypal",
      amount: u.plan === "pro" ? 999 : 2999,
      at: isoDay(i < 6 ? i * 0.25 : Math.floor(i * 0.29 + (Math.sin(i * 0.47) + 1) * 0.9)),
      plan: u.plan,
      status: i === 8 ? "Pending" : "Paid",
    }))
  return {
    plans: defaults,
    methods: [newMethod("stripe")],
    users,
    payments,
    email: "admin@example.com",
    events: [],
  }
}
export function localData(): Snapshot {
  const raw = localStorage.getItem(demoKey)
  if (raw) return JSON.parse(raw)
  const fresh = demoData()
  localStorage.setItem(demoKey, JSON.stringify(fresh))
  return fresh
}
export function localUpdate(input: Change) {
  const change = changeSchema.parse(input)
  const state = localData()
  let title = ""
  if (change.kind === "plan") {
    const item = change.item
    state.plans = state.plans.map((p) => (p.id === item.id ? item : p))
    title = "Updated plan · " + item.name
  } else if (change.kind === "user") {
    const item = change.item
    state.users = state.users.map((u) => (u.id === item.id ? { ...u, ...item } : u))
    title = "Updated user · " + item.name
  } else if (change.kind === "method") {
    const item = change.item
    const exists = state.methods.some((m) => m.id === item.id)
    state.methods = exists
      ? state.methods.map((m) => (m.id === item.id ? item : m))
      : [...state.methods, item]
    title =
      (exists ? "Updated " : "Added ") +
      names[item.id] +
      (item.enabled ? " · enabled" : " · disabled")
  } else {
    const record = state.payments.find(
      (p) => p.id === change.item.id && p.provider === "bank" && p.status === "Pending",
    )
    if (!record) throw Error("Transfer is no longer pending.")
    record.status = change.item.approved ? "Paid" : "Declined"
    const user = state.users.find((u) => u.id === record.owner)!
    if (change.item.approved) {
      user.plan = "lifetime"
      user.credits += state.plans.find((p) => p.id === "lifetime")!.credits
    }
    title = record.status + " transfer · " + record.id
  }
  state.events = [{ title, actor: state.email, at: isoDay(0) }, ...state.events].slice(0, 200)
  localStorage.setItem(demoKey, JSON.stringify(state))
  return state
}
