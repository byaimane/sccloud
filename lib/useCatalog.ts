"use client"
import { useEffect, useState } from "react"
import { Catalog, configured, defaults, localData, demoKey } from "./console"
export function useCatalog() {
  const [catalog, set] = useState<Catalog>({ plans: defaults, methods: [] })
  useEffect(() => {
    let active = true
    function refresh() {
      if (!configured) {
        try {
          const { plans, methods } = localData()
          set({ plans, methods })
        } catch {}
      } else
        fetch("/api/catalog", { cache: "no-store" })
          .then(async (r) => {
            if (r.ok && active) set(await r.json())
          })
          .catch(() => {})
    }
    const changed = (e: StorageEvent) => {
      if (e.key === demoKey) refresh()
    }
    refresh()
    window.addEventListener("focus", refresh)
    window.addEventListener("storage", changed)
    return () => {
      active = false
      window.removeEventListener("focus", refresh)
      window.removeEventListener("storage", changed)
    }
  }, [])
  return catalog
}
