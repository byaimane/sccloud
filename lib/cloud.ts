import { createClient, SupabaseClient } from "@supabase/supabase-js"
let singleton: SupabaseClient | undefined
export function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return
  return (singleton ??= createClient(url, key, {
    auth: { flowType: "pkce", storageKey: "resumecraft:auth" },
  }))
}
