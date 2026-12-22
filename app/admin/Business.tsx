import { useEffect, useState } from "react"
import {
  ArrowUpRight,
  Plus,
  PenLine,
  Trash2,
  Mail,
  FileText,
  ChartNoAxesCombined,
  TicketPercent,
  Gift,
  Send,
  LifeBuoy,
} from "lucide-react"
import { studio, Ticket } from "@/lib/studio"
import { money, Snapshot } from "@/lib/console"
import { vendorIds, vendors, Vendor } from "@/lib/ai"
import { Modal } from "@/components/Controls"
import "./business.css"
export const businessPages = [
  ["AI costs", ChartNoAxesCombined],
  ["Offers", TicketPercent],
  ["Affiliates", Gift],
  ["Branding", PenLine],
  ["Blog", FileText],
  ["Campaigns", Mail],
  ["Support", LifeBuoy],
] as const
type Settings = {
  brand: string
  color: string
  logo: string
  trial_days: number
  trial_credits: number
  reward: number
  commission: number
  fallback: boolean
}
type Coupon = { code: string; percent: number; expires: string; enabled: boolean }
type Document = {
  id?: string
  title: string
  body: string
  kind: string
  published: boolean
  description: string
  sent: number
}
type Report = {
  settings: Settings
  codes: Coupon[]
  tickets: Ticket[]
  content: Document[]
  audience: number
  mailReady: boolean
  rewards: { affiliate: string; payment: string; credits: number; cents: number; paid: boolean }[]
  subscriptions: { plan: string; cadence: string; trial: boolean }[]
  rates: Partial<Record<Vendor, number>>
  usage: {
    provider: Vendor
    model: string
    requests: number
    credits: number
    refunds: number
    unpriced: number
    spend: number
  }[]
}
const sampleKey = "resumecraft:business:1"
function example(): Report {
  const saved = localStorage.getItem(sampleKey)
  if (saved) return JSON.parse(saved)
  return {
    settings: {
      brand: "ResumeCraft",
      color: "#2e5be8",
      logo: "",
      trial_days: 7,
      trial_credits: 5,
      reward: 10,
      commission: 10,
      fallback: true,
    },
    rates: { openai: 0.012, anthropic: 0.04, gemini: 0.009 },
    usage: vendorIds
      .slice(0, 3)
      .map((provider, i) => ({
        provider,
        model: vendors[provider].example,
        requests: [1854, 926, 418][i],
        credits: [1854, 1852, 418][i],
        refunds: 9 - i * 2,
        unpriced: 0,
        spend: [22.248, 37.04, 3.762][i],
      })),
    subscriptions: Array.from({ length: 104 }, (_, i) => ({
      plan: i % 4 ? "pro" : "premium",
      cadence: i % 3 ? "month" : "year",
      trial: i < 7,
    })),
    codes: [
      {
        code: "WELCOME20",
        percent: 20,
        enabled: true,
        expires: new Date(Date.now() + 86400000 * 45).toISOString().slice(0, 10),
      },
    ],
    rewards: [{ affiliate: "1", payment: "RC-4381", credits: 10, cents: 300, paid: false }],
    tickets: [
      {
        id: "1",
        owner: "2",
        subject: "Can I update a shared resume?",
        body: "I changed my job title. How do I update the published copy?",
        closed: false,
        updated: new Date().toISOString(),
        answer: "",
      },
    ],
    content: [],
    mailReady: false,
    audience: 84,
  }
}
function simulate(r: Report, op: string, value: unknown) {
  const next = structuredClone(r)
  if (op === "settings") next.settings = value as Settings
  if (op === "coupon") {
    const v = value as Coupon
    next.codes = [v, ...next.codes.filter((c) => c.code !== v.code)]
  }
  if (op === "rate") {
    const v = value as { provider: Vendor; usd: number }
    next.rates[v.provider] = v.usd
  }
  if (op === "content") {
    const v = value as Document
    next.content = [
      { ...v, id: v.id || crypto.randomUUID() },
      ...next.content.filter((c) => c.id !== v.id),
    ]
  }
  if (op === "discard") next.content = next.content.filter((c) => c.id !== (value as Document).id)
  if (op === "reply")
    next.tickets = next.tickets.map((t) =>
      t.id === (value as Ticket).id ? { ...t, ...(value as Ticket) } : t,
    )
  if (op === "payout")
    next.rewards = next.rewards.map((t) =>
      t.payment === (value as { payment: string }).payment ? { ...t, paid: true } : t,
    )
  localStorage.setItem(sampleKey, JSON.stringify(next))
  return next
}
const usd = (d: number) => money(Math.round(d * 100))
export function Business({
  data,
  page,
  demo,
  refresh,
}: {
  data: Snapshot
  page: string
  demo: boolean
  refresh: () => void
}) {
  const [r, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [message, note] = useState(""),
    [doc, choose] = useState<Document>(),
    [logo, upload] = useState<string>(),
    [provider, select] = useState<Vendor>("openai")
  useEffect(() => {
    let alive = true
    if (demo) set(example())
    else
      studio<Report>("admin")
        .then((x) => {
          if (alive) set(x)
        })
        .catch((e) => {
          if (alive) note(e.message)
        })
    return () => {
      alive = false
    }
  }, [demo, data])
  if (!r) return <div className="adcard module">{message || "Loading…"}</div>
  const report = r,
    s = r.settings
  async function act(op: string, value: unknown, done?: () => void) {
    wait(true)
    note("")
    try {
      if (op === "send") {
        if (demo) throw Error("Email delivery is off in demo mode.")
        const sent = await studio<{ sent: number }>("send", value, "/api/campaign")
        note(sent.sent ? sent.sent + " accepted for delivery." : "No remaining subscribers.")
      } else {
        const result = demo ? simulate(report, op, value) : await studio<Report>(op, value)
        set({ ...result, mailReady: report.mailReady })
        note(demo ? "Saved to this sample dashboard." : "Saved.")
      }
      done?.()
      if (!demo) refresh()
    } catch (e) {
      note((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const paid =
    data.payments.filter((p) => p.status === "Paid").reduce((n, p) => n + p.amount, 0) / 100
  const cost = r.usage.reduce((n, m) => n + m.spend, 0)
  const commission = r.rewards.reduce((n, m) => n + m.cents, 0) / 100
  const missing = r.usage.reduce((n, m) => n + m.unpriced, 0)
  const subscribers = r.subscriptions.filter((x) => !x.trial)
  const member = (id: string) => data.users.find((u) => u.id === id)?.email || "Removed account"
  const blog = page === "Blog",
    kind = blog ? "post" : "campaign",
    docs = r.content.filter((p) => p.kind === kind)
  const metrics = (rows: [string, number | string][]) => (
    <div className="bizMetrics">
      {rows.map(([label, value]) => (
        <div key={label} className="adcard">
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
  const settings = (patch: Partial<Settings>) => act("settings", { ...s, ...patch })
  const empty = () =>
    choose({ title: "", body: "", description: "", published: false, kind, sent: 0 })
  return (
    <div className="business stack">
      {message && !doc && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {page === "AI costs" && (
        <>
          {metrics([
            ["Gross revenue", usd(paid)],
            ["Estimated AI spend", usd(cost)],
            ["Affiliate commissions", usd(commission)],
            ["Estimated contribution", missing ? "Incomplete" : usd(paid - cost - commission)],
          ])}
          <section className="adcard module stack">
            <div className="row between wrap">
              <h2>Model usage</h2>
              <small>All time · USD</small>
            </div>
            <div className="bizTable">
              <table>
                <thead>
                  <tr>
                    {["Provider & model", "Drafts", "Credits", "Refunds", "Est. cost"].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.usage.map((u) => (
                    <tr key={u.provider + u.model}>
                      <td>
                        <b>{vendors[u.provider].name}</b>
                        <small>{u.model}</small>
                      </td>
                      <td>{u.requests}</td>
                      <td>{u.credits}</td>
                      <td>{u.refunds}</td>
                      <td>{usd(u.spend)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!r.usage.length && <p>Usage will appear after the first AI request.</p>}
            <small>
              {missing} unpriced drafts. Estimates use the rate at generation time. Contribution
              excludes payment fees, refunds, hosting and taxes.
            </small>
          </section>
          <div className="bizGrid">
            <form
              className="adcard module stack"
              onSubmit={(e) => {
                e.preventDefault()
                act("rate", { provider, usd: Number(new FormData(e.currentTarget).get("usd")) })
              }}
            >
              <h2>Cost per successful draft</h2>
              <label className="field">
                Provider
                <select value={provider} onChange={(e) => select(e.target.value as Vendor)}>
                  {vendorIds.map((v) => (
                    <option key={v} value={v}>
                      {vendors[v].name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Average cost in USD
                <input
                  name="usd"
                  key={provider}
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="0.00001"
                  defaultValue={r.rates[provider]}
                  placeholder="0.012"
                />
              </label>
              <button className="primary" disabled={busy}>
                Save rate
              </button>
            </form>
            <section className="adcard module stack">
              <h2>Subscriptions</h2>
              {[
                ["Monthly", subscribers.filter((x) => x.cadence !== "year").length],
                ["Annual", subscribers.filter((x) => x.cadence === "year").length],
                ["Free trials", r.subscriptions.length - subscribers.length],
              ].map(([k, v]) => (
                <div className="between" key={k}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
              <hr />
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={s.fallback}
                  onChange={(e) => settings({ fallback: e.target.checked })}
                />{" "}
                Allow automatic provider fallback
              </label>
              <small>
                Members choose the backup model and approve data sharing before generation.
              </small>
            </section>
          </div>
        </>
      )}
      {page === "Offers" && (
        <>
          <div className="bizGrid">
            <form
              className="adcard module stack"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget,
                  f = new FormData(form)
                act(
                  "coupon",
                  {
                    code: String(f.get("code")).trim().toUpperCase(),
                    percent: Number(f.get("percent")),
                    enabled: true,
                    expires: f.get("expires"),
                  },
                  () => form.reset(),
                )
              }}
            >
              <h2>Discount code</h2>
              <small>
                Applies once to the first Stripe subscription invoice, including annual plans.
              </small>
              <label className="field">
                Coupon code
                <input
                  name="code"
                  placeholder="WELCOME20"
                  pattern="[a-zA-Z0-9_\-]{3,24}"
                  required
                />
              </label>
              <div className="careerGrid">
                <label className="field">
                  Discount (%)
                  <input type="number" min="1" max="90" required name="percent" defaultValue="20" />
                </label>
                <label className="field">
                  Valid through
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    required
                    name="expires"
                  />
                </label>
              </div>
              <button disabled={busy} className="primary">
                Save coupon
              </button>
            </form>
            <form
              className="adcard module stack"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                settings({
                  trial_days: Number(f.get("days")),
                  trial_credits: Number(f.get("credits")),
                })
              }}
            >
              <h2>Premium trial</h2>
              <small>
                Once per eligible account. No card or automatic renewal. Set days to zero to pause
                new trials.
              </small>
              <div className="careerGrid">
                <label className="field">
                  Days
                  <input
                    required
                    type="number"
                    min="0"
                    max="30"
                    name="days"
                    defaultValue={s.trial_days}
                  />
                </label>
                <label className="field">
                  AI credits
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    name="credits"
                    defaultValue={s.trial_credits}
                  />
                </label>
              </div>
              <p>Members can start a trial in Career hub → Rewards.</p>
              <button disabled={busy} className="secondary">
                Save trial
              </button>
            </form>
          </div>
          <section className="adcard module stack">
            <h2>Coupons</h2>
            {!r.codes.length && <small>No codes yet.</small>}
            {r.codes.map((c) => (
              <div className="row between wrap bizLine" key={c.code}>
                <b>{c.code}</b>
                <span>{c.percent}% off</span>
                <small>Until {c.expires}</small>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => act("coupon", { ...c, enabled: !c.enabled })}
                >
                  {c.enabled ? "Disable" : "Enable"}
                </button>
              </div>
            ))}
          </section>
        </>
      )}
      {page === "Affiliates" && (
        <>
          {metrics([
            ["Conversions", r.rewards.length],
            ["Credits granted", r.rewards.reduce((n, x) => n + x.credits, 0)],
            ["Commission", usd(commission)],
            ["Pending payout", money(r.rewards.reduce((n, x) => n + (x.paid ? 0 : x.cents), 0))],
          ])}
          <form
            className="adcard module stack"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              settings({ reward: Number(f.get("reward")), commission: Number(f.get("commission")) })
            }}
          >
            <h2>First purchase rewards</h2>
            <small>
              Members opt into a referral before paying. Credits are automatic. Review and pay
              commissions outside the app.
            </small>
            <div className="careerGrid">
              <label className="field">
                Referral credits
                <input
                  name="reward"
                  type="number"
                  required
                  min="0"
                  max="1000"
                  defaultValue={s.reward}
                />
              </label>
              <label className="field">
                Commission (%)
                <input
                  name="commission"
                  type="number"
                  required
                  min="0"
                  max="50"
                  defaultValue={s.commission}
                />
              </label>
            </div>
            <button className="primary" disabled={busy}>
              Save rewards
            </button>
          </form>
          <section className="adcard module stack">
            <h2>Commission ledger</h2>
            {r.rewards.length === 0 && <p>No qualifying purchases yet.</p>}
            {r.rewards.map((x) => (
              <div key={x.payment} className="row between wrap bizLine">
                <span>
                  {member(x.affiliate)}
                  <small>{x.payment}</small>
                </span>
                <b>{money(x.cents)}</b>
                {x.paid ? (
                  "Paid"
                ) : (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      confirm("Confirm this commission was paid separately?") &&
                      act("payout", { payment: x.payment })
                    }
                  >
                    Mark paid
                  </button>
                )}
              </div>
            ))}
          </section>
        </>
      )}
      {page === "Branding" && (
        <form
          className="adcard module stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            settings({
              brand: String(f.get("brand")).trim(),
              color: String(f.get("color")),
              logo: logo ?? s.logo,
            })
          }}
        >
          <h2>Website identity</h2>
          <small>
            Update the wordmark, primary controls and app logo. The colors in members’ resumes stay
            the same.
          </small>
          <div className="brandSample">
            <img src={(logo ?? s.logo) || "/logo.svg"} alt="Logo preview" />
            {s.brand}
            <span style={{ background: s.color }}>AI</span>
          </div>
          <div className="careerGrid">
            <label className="field">
              Website name
              <input required maxLength={22} name="brand" defaultValue={s.brand} />
            </label>
            <label className="field">
              Accent color
              <input type="color" name="color" defaultValue={s.color} />
            </label>
          </div>
          <label className="field">
            Logo · PNG or JPEG up to 70 KB
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                if (f.size > 70000 || !["image/png", "image/jpeg"].includes(f.type)) {
                  note("Choose a PNG or JPEG below 70 KB.")
                  return
                }
                const reader = new FileReader()
                reader.onload = () => upload(String(reader.result))
                reader.readAsDataURL(f)
              }}
            />
          </label>
          <div className="row wrap">
            <button className="primary" disabled={busy}>
              Save branding
            </button>
            <button className="secondary" type="button" onClick={() => upload("")}>
              Use default logo
            </button>
          </div>
        </form>
      )}
      {(blog || page === "Campaigns") && (
        <>
          {!blog &&
            metrics([
              ["Opted in", r.audience],
              ["Campaigns", docs.length],
              ["Accepted emails", docs.reduce((n, c) => n + c.sent, 0)],
              ["Delivery", r.mailReady ? "Ready" : "Off"],
            ])}
          <section className="adcard module stack">
            <div className="row between wrap">
              <h2>{blog ? "Articles & SEO" : "Email campaigns"}</h2>
              <button className="primary" onClick={empty}>
                <Plus />
                {blog ? "New post" : "New campaign"}
              </button>
            </div>
            <small>
              {blog
                ? "Publish to /blog with a dedicated page, custom meta description and sitemap entry."
                : "Send up to 25 opted-in members per batch. Each email includes an unsubscribe link. Configure Resend and a verified sender to enable delivery."}
            </small>
            {!docs.length && (
              <div className="emptyCareer">
                {blog ? <FileText /> : <Mail />}
                <h3>{blog ? "Write your first article" : "Create a campaign"}</h3>
                <p>Save a draft to get started.</p>
              </div>
            )}
            {docs.map((c) => (
              <div className="row wrap between bizLine" key={c.id}>
                <div>
                  <b>{c.title}</b>
                  <small>
                    {blog ? (c.published ? "Published" : "Draft") : c.sent + " accepted"}
                  </small>
                </div>
                <div className="row wrap">
                  {blog && c.published && !demo && (
                    <a
                      className="secondary"
                      target="_blank"
                      rel="noreferrer"
                      href={"/blog/" + c.id}
                    >
                      View <ArrowUpRight />
                    </a>
                  )}
                  {!blog && (
                    <button
                      className="secondary"
                      disabled={!r.mailReady || busy || !r.audience}
                      onClick={() =>
                        confirm("Send the next batch to up to 25 subscribed members now?") &&
                        act("send", { id: c.id, confirm: true })
                      }
                    >
                      <Send />
                      Send batch
                    </button>
                  )}
                  <button
                    className="secondary"
                    onClick={() => choose(c.sent ? { ...c, id: undefined, sent: 0 } : c)}
                  >
                    {c.sent ? "Duplicate" : "Edit"}
                  </button>
                  {!c.sent && (
                    <button
                      className="iconBtn"
                      aria-label="Delete draft"
                      disabled={busy}
                      onClick={() => confirm("Delete this item?") && act("discard", { id: c.id })}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
          {doc && (
            <Modal
              title={blog ? "Article editor" : "Campaign editor"}
              close={() => choose(undefined)}
            >
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  act(
                    "content",
                    {
                      ...doc,
                      title: f.get("title"),
                      body: f.get("body"),
                      description: f.get("description") || "",
                      published: f.has("published"),
                    },
                    () => choose(undefined),
                  )
                }}
              >
                <label className="field">
                  {blog ? "Title" : "Subject"}
                  <input name="title" required maxLength={120} defaultValue={doc.title} />
                </label>
                {blog && (
                  <label className="field">
                    Meta description
                    <textarea
                      rows={2}
                      name="description"
                      maxLength={180}
                      defaultValue={doc.description}
                    />
                  </label>
                )}
                <label className="field">
                  {blog ? "Article" : "Email body"}
                  <textarea
                    rows={9}
                    required
                    name="body"
                    maxLength={25000}
                    defaultValue={doc.body}
                  />
                </label>
                {blog && (
                  <label>
                    <input name="published" type="checkbox" defaultChecked={doc.published} />{" "}
                    Publish on save
                  </label>
                )}
                {message && <small role="status">{message}</small>}
                <button className="primary" disabled={busy}>
                  Save {blog ? "post" : "campaign"}
                </button>
              </form>
            </Modal>
          )}
        </>
      )}
      {page === "Support" && (
        <>
          {metrics([
            ["Tickets", r.tickets.length],
            ["Open", r.tickets.filter((t) => !t.closed).length],
            ["Closed", r.tickets.filter((t) => t.closed).length],
            ["Email opt-ins", r.audience],
          ])}
          {!r.tickets.length && (
            <div className="adcard emptyCareer">
              <LifeBuoy />
              <h3>No support requests</h3>
            </div>
          )}
          {r.tickets.map((t) => (
            <form
              className="adcard module stack"
              key={t.id + t.updated}
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget)
                act("reply", { id: t.id, answer: form.get("answer"), closed: form.has("closed") })
              }}
            >
              <div className="between row wrap">
                <h2>{t.subject}</h2>
                <small>
                  {t.closed ? "Closed" : "Open"} · {member(t.owner)}
                </small>
              </div>
              <p>{t.body}</p>
              <label className="field">
                Reply in Career hub
                <textarea
                  name="answer"
                  maxLength={3000}
                  rows={3}
                  defaultValue={t.answer}
                  required
                />
              </label>
              <div className="between row wrap">
                <label>
                  <input type="checkbox" name="closed" defaultChecked={t.closed} /> Close ticket
                </label>
                <button className="primary" disabled={busy}>
                  Save reply
                </button>
              </div>
            </form>
          ))}
        </>
      )}
    </div>
  )
}
