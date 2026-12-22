"use client"
import { useEffect, useState } from "react"
import {
  LayoutDashboard,
  CreditCard,
  Bot,
  Users,
  Layers3,
  ReceiptText,
  History,
  Database,
  ArrowUpRight,
  ChevronRight,
  Menu,
  X,
  LogOut,
  CalendarDays,
  Download,
  Plus,
  ChevronDown,
  RefreshCw,
  ShieldCheck,
  FlaskConical,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react"
import { Logo } from "@/components/Controls"
import { SignIn } from "@/components/SignIn"
import {
  configured,
  localData,
  localUpdate,
  changeSchema,
  providers,
  demoKey,
  Snapshot,
  Change,
  Provider,
  names,
} from "@/lib/console"
import { client } from "@/lib/cloud"
import { download } from "@/lib/files"
import { Analytics, inRange } from "./Analytics"
import { EditModal, Plans, Methods, Records, Target, initial } from "./Panels"
import "./admin.css"
import { AIProviders } from "./AIProviders"
import { Business, businessPages } from "./Business"
const pages = [
  ["Overview", LayoutDashboard],
  ["Users", Users],
  ["Plans", Layers3],
  ["AI providers", Bot],
  ["Payment methods", CreditCard],
  ["Transactions", ReceiptText],
  ...businessPages,
  ["Activity log", History],
  ["Database", Database],
] as const
const slug = (name: string) => name.replaceAll(" ", "-").toLowerCase()
function exportCsv(data: Snapshot, page: string, range: number) {
  const rows =
    page === "Users"
      ? [
          ["Name", "Email", "Plan", "AI credits", "Suspended", "Joined"],
          ...data.users.map((u) => [u.name, u.email, u.plan, u.credits, u.suspended, u.joined]),
        ]
      : [
          ["Payment ID", "Date", "Plan", "Method", "Amount USD", "Status"],
          ...data.payments
            .filter((p) => page !== "Overview" || inRange(p.at, range))
            .map((p) => [
              p.id,
              p.at,
              p.plan,
              names[p.provider],
              (p.amount / 100).toFixed(2),
              p.status,
            ]),
        ]
  const text = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[\s]*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n")
  download(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
    "resumecraft-" + slug(page) + ".csv",
  )
}
export default function Admin() {
  const [preview, setDemo] = useState(!configured),
    [data, set] = useState<Snapshot>(),
    [ready, methods] = useState<Provider[]>([]),
    [page, display] = useState("Overview")
  const [loading, load] = useState(true),
    [busy, wait] = useState(false),
    [message, note] = useState(""),
    [error, err] = useState(""),
    [open, show] = useState<Target>(),
    [menu, toggle] = useState(false),
    [range, period] = useState(30)
  const [signed, hasSession] = useState(false)
  const [dbStatus, db] = useState("Checking…")
  function go(name: string) {
    location.hash = slug(name)
    display(name)
    toggle(false)
    window.scrollTo(0, 0)
  }
  async function request(demo: boolean, change?: Change) {
    wait(true)
    err("")
    try {
      if (demo) {
        set(change ? localUpdate(change) : localData())
        methods([...providers])
      } else {
        const token = (await client()?.auth.getSession())?.data.session?.access_token
        hasSession(!!token)
        if (!token) {
          set(undefined)
          return
        }
        const response = await fetch("/api/admin", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify(change || { kind: "read" }),
        })
        const result = await response.json()
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            set(undefined)
            show(undefined)
          }
          throw Error(result.error || "Could not load data.")
        }
        set(result.data)
        methods(result.ready)
      }
      if (change) {
        show(undefined)
        note("Changes saved" + (demo ? " in this demo" : " to Supabase"))
      }
    } catch (e) {
      err((e as Error).message)
    } finally {
      wait(false)
      load(false)
    }
  }
  function save(c: Change) {
    const change = changeSchema.safeParse(c)
    if (!change.success) {
      err(change.error.issues[0].message)
      return
    }
    request(preview, change.data)
  }
  function edit(t: Target) {
    err("")
    show(t)
  }
  useEffect(() => {
    const demo = !configured || new URLSearchParams(location.search).get("demo") === "1"
    setDemo(demo)
    function hash() {
      display(pages.find(([p]) => slug(p) === location.hash.slice(1))?.[0] || "Overview")
    }
    hash()
    window.addEventListener("hashchange", hash)
    if (configured)
      fetch("/api/catalog")
        .then(async (r) =>
          db(r.ok && (await r.json()).source === "supabase" ? "Connected" : "Unavailable"),
        )
        .catch(() => db("Unavailable"))
    else db("Not configured")
    if (demo) request(true)
    const listener = demo
      ? null
      : client()?.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT") {
            set(undefined)
            hasSession(false)
            show(undefined)
            load(false)
          }
          if (event === "SIGNED_IN" || event === "INITIAL_SESSION")
            setTimeout(() => request(false), 0)
        })
    return () => {
      listener?.data.subscription.unsubscribe()
      window.removeEventListener("hashchange", hash)
    }
  }, [])
  useEffect(() => {
    const t = setTimeout(() => note(""), 3200)
    return () => clearTimeout(t)
  }, [message])
  const logout = async () => {
    set(undefined)
    hasSession(false)
    err("")
    await client()?.auth.signOut({ scope: "local" })
  }
  if (loading)
    return (
      <div className="adGate">
        <LoaderCircle className="animate-spin" />
      </div>
    )
  if (!data)
    return (
      <main className="adGate">
        <div className="adcard stack">
          <Logo />
          <h1>Admin sign in</h1>
          <p>Access requires a verified administrator account.</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {signed ? (
            <>
              <button className="primary" onClick={() => request(false)}>
                Try again
              </button>
              <button className="secondary" onClick={logout}>
                Switch account
              </button>
            </>
          ) : (
            <SignIn admin />
          )}
          <a className="secondary" href="/admin?demo=1">
            <FlaskConical />
            Explore sample dashboard
          </a>
          <a href="/home" className="link">
            Back to website
          </a>
        </div>
      </main>
    )
  const others = providers.filter((p) => !data.methods.some((m) => m.id === p))
  return (
    <div className={"adminRoot " + (menu ? "menuOpen" : "")}>
      {menu && (
        <button className="menuMask" aria-label="Close navigation" onClick={() => toggle(false)} />
      )}
      <aside>
        <div className="between">
          <Logo />
          <button className="menuButton" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        <nav>
          {pages.map(([name, Icon], i) => (
            <div key={name}>
              {(i === 0 || name === "Activity log" || name === "AI costs") && (
                <small>{i === 0 ? "Workspace" : name === "AI costs" ? "Business" : "System"}</small>
              )}
              <button
                aria-label={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
                {name === "Transactions" && data.payments.some((p) => p.status === "Pending") && (
                  <b>{data.payments.filter((p) => p.status === "Pending").length}</b>
                )}
              </button>
            </div>
          ))}
        </nav>
        <div className="adFoot">
          <a href="/home">
            View website
            <ArrowUpRight />
          </a>
          <a href="/">
            Open builder
            <ArrowUpRight />
          </a>
          <div className="row">
            <i className="av av0">{initial(data.email)}</i>
            <div>
              <b>{preview ? "Demo admin" : "Administrator"}</b>
              <small title={data.email}>{data.email}</small>
            </div>
            {!preview && (
              <button className="iconBtn" aria-label="Sign out" onClick={logout}>
                <LogOut />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main>
        <header className="between">
          <div className="row">
            <button
              aria-label="Open navigation"
              className="menuButton"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <span>Admin</span>
            <ChevronRight />
            {page}
          </div>
          <div className="row">
            <span className="adstatus orange">
              {preview
                ? "Sample data"
                : process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
                  ? "Live billing"
                  : "Test mode"}
            </span>
            {preview && configured ? (
              <a className="secondary" href="/admin">
                Admin sign in
              </a>
            ) : (
              <button
                className="iconBtn"
                aria-label="Refresh"
                disabled={busy}
                onClick={() => request(preview)}
              >
                <RefreshCw />
              </button>
            )}
          </div>
        </header>
        <div className="adContent">
          <div className="adTitle between">
            <h1>{page}</h1>
            <div className="row">
              {page === "Overview" && (
                <label>
                  <CalendarDays />
                  <select
                    value={range}
                    aria-label="Report range"
                    onChange={(e) => period(Number(e.target.value))}
                  >
                    {[7, 30, 90].map((n) => (
                      <option value={n} key={n}>
                        Last {n} days
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              )}
              {["Overview", "Users", "Transactions"].includes(page) && (
                <button className="primary" onClick={() => exportCsv(data, page, range)}>
                  <Download />
                  Export CSV
                </button>
              )}
              {page === "Payment methods" && others.length > 0 && (
                <button className="primary" onClick={() => edit({ type: "method" })}>
                  <Plus />
                  Add method
                </button>
              )}
            </div>
          </div>
          {error && !open && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {page === "Overview" && (
            <>
              <Analytics data={data} range={range} go={go} />
              <Records data={data} edit={edit} mode="Recent" all={() => go("Transactions")} />
            </>
          )}
          {(page === "Transactions" || page === "Users") && (
            <Records data={data} key={page} edit={edit} mode={page} />
          )}
          {businessPages.some(([p]) => p === page) && (
            <Business
              key={page}
              page={page}
              data={data}
              demo={preview}
              refresh={() => request(preview)}
            />
          )}
          {page === "Plans" && <Plans data={data} edit={edit} />}
          {page === "AI providers" && (
            <AIProviders
              plans={data.plans}
              demo={preview}
              notify={note}
              refresh={() => request(preview)}
            />
          )}
          {page === "Payment methods" && (
            <Methods data={data} edit={edit} ready={ready} demo={preview} />
          )}
          {page === "Activity log" && (
            <div className="adcard audit">
              {data.events.length ? (
                data.events.map((e, i) => (
                  <div key={i} className="row">
                    <i className="av av2">
                      <History />
                    </i>
                    <div>
                      <b>{e.title}</b>
                      <small>{e.actor}</small>
                    </div>
                    <small>{new Date(e.at).toLocaleString()}</small>
                  </div>
                ))
              ) : (
                <p className="adEmpty">Admin changes will appear here.</p>
              )}
            </div>
          )}
          {page === "Database" && (
            <div className="stack">
              <div className="adcard gateway">
                <i className="av av2">
                  <Database />
                </i>
                <div>
                  <h2>Supabase</h2>
                  <small>ResumeCraft · Private schema</small>
                </div>
                <span className={"adstatus " + (dbStatus !== "Connected" ? "off" : "")}>
                  {dbStatus}
                </span>
              </div>
              <div className="infoPanel">
                <ShieldCheck />
                {preview
                  ? "This sample dashboard saves changes in this browser only. The connection check reads the public plan catalog."
                  : "Only members of ResumeCraft appear here. Administrator access does not include private resume content."}
              </div>
              {preview && (
                <button
                  className="secondary"
                  onClick={() => {
                    if (confirm("Reset this browser’s sample dashboard?")) {
                      localStorage.removeItem(demoKey)
                      localStorage.removeItem(demoKey + ":ai")
                      localStorage.removeItem("resumecraft:business:1")
                      request(true)
                    }
                  }}
                >
                  Reset sample data
                </button>
              )}
            </div>
          )}
        </div>
      </main>
      {open && (
        <EditModal
          data={data}
          target={open}
          error={error}
          save={save}
          busy={busy}
          close={() => {
            if (!busy) {
              err("")
              show(undefined)
            }
          }}
        />
      )}
      {message && (
        <div className="toast row" role="status">
          <CheckCircle2 />
          {message}
        </div>
      )}
    </div>
  )
}
