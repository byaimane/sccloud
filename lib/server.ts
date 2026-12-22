import { NextRequest } from "next/server"
const counters = new Map<string, number[]>()
export function limited(req: NextRequest, key: string, count = 8) {
  const now = Date.now()
  const id =
    key +
    ":" +
    (req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ||
      "local")
  if (counters.size > 5000) counters.clear()
  const recent = (counters.get(id) || []).filter((t) => now - t < 60000)
  if (recent.length >= count) return true
  counters.set(id, [...recent, now])
  return false
}
export async function readJSON(req: NextRequest, max = 1000000) {
  if (!req.body || !req.headers.get("content-type")?.startsWith("application/json")) return null
  const reader = req.body.getReader()
  let len = 0
  const parts = []
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    len += value.length
    if (len > max) {
      await reader.cancel()
      return null
    }
    parts.push(Buffer.from(value))
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString())
  } catch {
    return null
  }
}
