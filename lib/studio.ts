import { client } from "./cloud"
export async function studio<T>(op: string, a: unknown = {}, path = "/api/studio"): Promise<T> {
  const token = (await client()?.auth.getSession())?.data.session?.access_token
  if (!token) throw Error("Sign in to use this feature.")
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(path === "/api/studio" ? { op, a } : a),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error || "Please try again later.")
  return data
}
export type Ticket = {
  id: string
  owner: string
  subject: string
  body: string
  answer: string
  closed: boolean
  updated: string
}
export type MemberStudio = {
  plan: string
  trialDays: number
  trialCredits: number
  trial: boolean
  until: number
  marketing: boolean
  referred: boolean
  invitation: string
  reward: number
  commission: number
  paid: number
  earnings: number
  tickets: Ticket[]
  links: { id: string; title: string; created: string; kind: string }[]
}
