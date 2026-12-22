import { connection } from "./member"
export async function published<T>(op: string, ref?: string): Promise<T | null> {
  if (ref && !/^[0-9a-f-]{36}$/i.test(ref)) return null
  const db = connection()
  if (!db) return null
  const result = await db.rpc("resumecraft_published", { op, ref: ref || null })
  return result.error ? null : result.data
}
export type Post = { id: string; title: string; description: string; updated: string; body: string }
