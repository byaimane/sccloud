"use client"
import { useLocale } from "./Locale"
import { useState, useEffect } from "react"
import { client } from "@/lib/cloud"
export function SignIn({ admin = false }: { admin?: boolean }) {
  const { t } = useLocale()
  const [google, enable] = useState(false)
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!key) return
    fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings", { headers: { apikey: key } })
      .then((r) => r.json())
      .then((data) => enable(data.external?.google === true))
      .catch(() => {})
  }, [])
  const [create, signup] = useState(false),
    [busy, setBusy] = useState(false),
    [note, msg] = useState("")
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    msg("")
    const data = new FormData(e.currentTarget)
    const credentials = {
      email: String(data.get("email")).trim(),
      password: String(data.get("password")),
    }
    try {
      const auth = client()!.auth
      const result = create
        ? await auth.signUp({
            ...credentials,
            options: { emailRedirectTo: location.origin + (admin ? "/admin" : "/?account") },
          })
        : await auth.signInWithPassword(credentials)
      if (result.error) throw result.error
      if (!result.data.session) {
        msg(
          "Check your email for the Supabase verification link. After confirming, return here to sign in.",
        )
        signup(false)
      }
    } catch (e) {
      msg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      {google && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={async () => {
            const { error } = await client()!.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: location.origin + (admin ? "/admin" : "/?account") },
            })
            if (error) msg(error.message)
          }}
        >
          {t("Continue with Google")}
        </button>
      )}
      <label className="field">
        {t("Email")}
        <input
          autoComplete="email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
        />
      </label>
      <label className="field">
        {t("Password")}
        <input
          autoComplete={create ? "new-password" : "current-password"}
          name="password"
          type="password"
          required
          minLength={create ? 10 : 1}
          placeholder={create ? "At least 10 characters" : "Enter password"}
        />
      </label>
      {note && <p role="status">{note}</p>}
      <button className="primary" disabled={busy}>
        {busy
          ? "Please wait…"
          : create
            ? t("Create account")
            : admin
              ? "Sign in to dashboard"
              : t("Sign in")}
      </button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => {
          signup(!create)
          msg("")
        }}
      >
        {create ? t("Back to sign in") : t("First time here? Create an account")}
      </button>
      {create && (
        <p>Verify your email to sign in. Creating an account does not grant admin privileges.</p>
      )}
    </form>
  )
}
