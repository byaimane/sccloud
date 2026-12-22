"use client"
import { useState } from "react"
export default function Unsubscribe() {
  const [message, set] = useState("")
  return (
    <main className="reading">
      <h1>Email preferences</h1>
      <p>Stop receiving marketing emails from ResumeCraft.</p>
      <button
        className="primary"
        disabled={!!message}
        onClick={async () => {
          const token = new URLSearchParams(location.search).get("token")
          const r =
            !!token &&
            (await fetch("/api/campaign", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token }),
            }).catch(() => null))
          set(
            r && r.ok
              ? "You’re unsubscribed."
              : "Unable to update preferences. Check the link or sign in to your account.",
          )
        }}
      >
        Unsubscribe
      </button>
      <p role="status">{message}</p>
    </main>
  )
}
