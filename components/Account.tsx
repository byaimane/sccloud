import { useEffect, useRef, useState } from "react"
import { CloudUpload, Trash2, CloudDownload, ShieldCheck } from "lucide-react"
import { CV, schema } from "@/lib/resume"
import { client } from "@/lib/cloud"
import { price, money, Plan, Gateway } from "@/lib/console"
import { IconButton } from "./Controls"
import { SignIn } from "./SignIn"
type Info = {
  email: string
  plan: string
  credits: number
  methods: Gateway[]
  plans: Plan[]
  docs: CV[]
  admin: boolean
  portal: boolean
  managed: boolean
  pack: boolean
  trial?: boolean
  pending: string | null
}
export function Account({ cv, open }: { cv: CV; open: (cv: CV) => void }) {
  const [yearly, annual] = useState(false),
    [coupon, code] = useState("")
  const [info, update] = useState<Info>()
  const [message, note] = useState(""),
    [busy, load] = useState(false),
    [signed, setSigned] = useState(false)
  const cloud = client()
  const capturing = useRef(false)
  async function request(action: string, params: Record<string, unknown> = {}) {
    if (!cloud) return
    load(true)
    note("")
    try {
      const {
        data: { session },
      } = await cloud.auth.getSession()
      setSigned(!!session)
      if (!session) {
        update(undefined)
        return
      }
      const headers = {
        authorization: "Bearer " + session.access_token,
        "content-type": "application/json",
      }
      const url = new URL(location.href)
      let captured = false
      if (action === "status" && url.searchParams.get("paypal") === "1" && !capturing.current) {
        capturing.current = true
        const result = await fetch("/api/paypal/capture", {
          method: "POST",
          headers,
          body: JSON.stringify({ id: url.searchParams.get("token") }),
        })
        if (!result.ok) throw Error((await result.json()).error)
        window.history.replaceState(null, "", "/?account")
        captured = true
      }
      const res = await fetch(action === "checkout" ? "/api/checkout" : "/api/account", {
        method: "POST",
        headers,
        body: JSON.stringify({ action, ...params }),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error)
      if (result.url) {
        location.assign(result.url)
        return
      }
      if (result.deleted) {
        await cloud.auth.signOut({ scope: "local" })
        update(undefined)
        note("ResumeCraft cloud data deleted. Local drafts and shared Supabase sign-in remain.")
        return
      }
      update(result)
      if (captured) note("Sandbox order confirmed.")
      if (action === "save") note("Private cloud backup updated.")
    } catch (e) {
      note((e as Error).message)
    } finally {
      load(false)
    }
  }
  useEffect(() => {
    if (!cloud) return
    let active = true
    const {
      data: { subscription },
    } = cloud.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        update(undefined)
        setSigned(false)
      }
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION")
        setTimeout(() => {
          if (active) request("status")
        }, 0)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [cloud])
  if (!cloud)
    return (
      <div className="stack">
        <b>Guest mode</b>
        <p>
          Your drafts are saved in this browser. Download a JSON backup to transfer them to another
          device. Cloud accounts and payments are disabled.
        </p>
        <a href="/admin" className="secondary">
          Sample dashboard
        </a>
      </div>
    )
  return (
    <div className="stack">
      {!signed ? (
        <SignIn />
      ) : info ? (
        <>
          <b>{info.email}</b>
          <p>
            {info.plans.find((p) => p.id === info.plan)?.name || info.plan} · {info.credits} AI
            credits remaining
          </p>
          {info.admin && (
            <a className="secondary" href="/admin">
              <ShieldCheck />
              Admin dashboard
            </a>
          )}
          <button disabled={busy} className="primary" onClick={() => request("save", { cv })}>
            <CloudUpload />
            Back up current resume
          </button>
          <p>Cloud backups are manual. Opening one creates a new local copy.</p>
          {info.docs
            .filter((d) => schema.safeParse(d).success)
            .map((d) => (
              <div key={d.id} className="row docRow">
                <button onClick={() => open({ ...schema.parse(d), id: crypto.randomUUID() })}>
                  <CloudDownload />
                  {d.title}
                </button>
                <IconButton
                  label="Delete cloud backup"
                  onClick={() => confirm("Delete cloud backup?") && request("remove", { id: d.id })}
                >
                  <Trash2 />
                </IconButton>
              </div>
            ))}
          {info.managed && info.portal && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => request("checkout", { provider: "stripe", plan: "portal" })}
            >
              Manage Stripe subscription
            </button>
          )}
          {info.plan !== "free" &&
            !info.trial &&
            info.pack &&
            info.methods.some((m) => m.id === "stripe") && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => request("checkout", { provider: "stripe", plan: "credits" })}
              >
                Buy 100 credits · view price at checkout
              </button>
            )}
          {(info.plan === "free" || info.trial) && info.methods.length > 0 && (
            <>
              <b>
                {process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
                  ? "Checkout"
                  : "Sandbox checkout · no real charges"}
              </b>
              {info.methods.some((m) => m.id === "stripe") && (
                <>
                  <label className="field">
                    Subscription
                    <select
                      value={yearly ? "year" : "month"}
                      onChange={(e) => annual(e.target.value === "year")}
                    >
                      <option value="month">Monthly</option>
                      <option value="year">Yearly · two months free</option>
                    </select>
                  </label>
                  {yearly && <p>Includes 12 months of credits up front.</p>}
                  <label className="field">
                    Coupon for first subscription invoice
                    <input
                      value={coupon}
                      maxLength={24}
                      placeholder="Optional code"
                      onChange={(e) => code(e.target.value)}
                    />
                  </label>
                </>
              )}
              {info.plans
                .filter((p) => p.id !== "free" && !(info.trial && p.id === "lifetime"))
                .map((p) => (
                  <div className="stack" key={p.id}>
                    {info.methods
                      .filter((m) => m.id === "stripe" || p.id === "lifetime")
                      .map((m) =>
                        m.id === "bank" ? (
                          <div key={m.id} className="stack">
                            <p>{m.instructions}</p>
                            {info.pending ? (
                              <p>Awaiting manual approval · {info.pending}</p>
                            ) : (
                              <button
                                className="secondary"
                                disabled={busy}
                                onClick={() => request("bank")}
                              >
                                {m.label} · {p.name} ·{" "}
                                {yearly && p.id !== "lifetime"
                                  ? money(p.price * 10) + " / year"
                                  : price(p)}
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            key={m.id}
                            disabled={busy}
                            className="secondary"
                            onClick={() =>
                              request("checkout", { provider: m.id, plan: p.id, yearly, coupon })
                            }
                          >
                            {m.label} · {p.name} ·{" "}
                            {yearly && p.id !== "lifetime"
                              ? money(p.price * 10) + " / year"
                              : price(p)}
                          </button>
                        ),
                      )}
                  </div>
                ))}
            </>
          )}
          {!info.admin && !info.managed && (
            <button
              className="remove"
              onClick={() =>
                confirm(
                  "Delete your ResumeCraft cloud profile and backups? Your shared login and local copies remain.",
                ) && request("delete")
              }
            >
              Delete ResumeCraft cloud data
            </button>
          )}
        </>
      ) : (
        <button className="secondary" disabled={busy} onClick={() => request("status")}>
          Reload account
        </button>
      )}
      {signed && (
        <button className="secondary" onClick={() => cloud.auth.signOut({ scope: "local" })}>
          Sign out
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
