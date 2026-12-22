"use client"
import { useState, useEffect } from "react"
import {
  BriefcaseBusiness,
  Link2,
  LifeBuoy,
  Gift,
  Plus,
  Trash2,
  ArrowUpRight,
  Copy,
  CalendarDays,
} from "lucide-react"
import { CV } from "@/lib/resume"
import { client } from "@/lib/cloud"
import { money } from "@/lib/console"
import { studio, MemberStudio } from "@/lib/studio"
import { LanguageSelect, useLocale } from "./Locale"
type Job = {
  id: string
  role: string
  company: string
  stage: string
  date: string
  notes: string
  resume: string
}
const stages = ["Saved", "Applied", "Interview", "Offer", "Closed"]
const storage = "resumecraft:applications"
function Tracker({ cv }: { cv: CV }) {
  const [jobs, list] = useState<Job[]>([]),
    [editing, edit] = useState<Partial<Job>>(),
    [filter, show] = useState("All"),
    [error, warn] = useState("")
  const { t } = useLocale()
  useEffect(() => {
    try {
      list(JSON.parse(localStorage.getItem(storage) || "[]"))
    } catch {
      warn("Can’t read local applications.")
    }
  }, [])
  function save(next: Job[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      list(next)
      edit(undefined)
      warn("")
    } catch {
      warn("Browser storage full. Changes could not be saved.")
    }
  }
  const visible = jobs.filter((j) => filter === "All" || j.stage === filter)
  return (
    <div className="stack">
      <div className="between wrap row">
        <b>
          {t("Job applications")} · {jobs.length}
        </b>
        <button className="primary" onClick={() => edit({ stage: "Saved" })}>
          <Plus />
          {t("Add job")}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {editing ? (
        <form
          className="stack panel"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const item = {
              ...Object.fromEntries(form),
              id: editing.id || crypto.randomUUID(),
              resume: editing.resume || cv.title,
            } as Job
            save([item, ...jobs.filter((j) => j.id !== item.id)])
          }}
        >
          <div className="careerGrid">
            {(["company", "role", "date"] as const).map((field, i) => (
              <label className="field" key={field}>
                {t(["Company", "Job title", "Follow-up"][i])}
                <input
                  type={i === 2 ? "date" : "text"}
                  name={field}
                  required={i !== 2}
                  maxLength={90}
                  defaultValue={editing[field]}
                />
              </label>
            ))}
            <label className="field">
              {t("Stage")}
              <select name="stage" defaultValue={editing.stage}>
                {stages.map((s) => (
                  <option value={s} key={s}>
                    {t(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            {t("Notes")}
            <textarea name="notes" maxLength={2000} rows={3} defaultValue={editing.notes} />
          </label>
          <p>{editing.resume || cv.title}</p>
          <div className="row">
            <button className="primary">{t("Save")}</button>
            <button type="button" className="secondary" onClick={() => edit(undefined)}>
              {t("Cancel")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="row wrap miniFilters">
            {["All", ...stages].map((s) => (
              <button key={s} aria-pressed={s === filter} onClick={() => show(s)}>
                {t(s)}
              </button>
            ))}
          </div>
          {!visible.length && (
            <div className="emptyCareer">
              <BriefcaseBusiness />
              <h3>{t("No applications here yet")}</h3>
              <p>{t("Track a role, save notes and set your next follow-up.")}</p>
            </div>
          )}
          {visible.map((j) => (
            <div className="panel stack" key={j.id}>
              <div className="row between">
                <div>
                  <b>{j.role}</b>
                  <p>
                    {j.company} · {j.resume}
                  </p>
                </div>
                <button
                  className="iconBtn"
                  aria-label="Delete application"
                  onClick={() =>
                    confirm("Remove this application?") && save(jobs.filter((v) => v.id !== j.id))
                  }
                >
                  <Trash2 />
                </button>
              </div>
              {j.notes && <p>{j.notes}</p>}
              {j.date && (
                <small className="row">
                  <CalendarDays />
                  {j.date}
                </small>
              )}
              <div className="between row">
                <label className="field">
                  <select
                    aria-label="Stage"
                    value={j.stage}
                    onChange={(e) =>
                      save(jobs.map((v) => (v.id === j.id ? { ...v, stage: e.target.value } : v)))
                    }
                  >
                    {stages.map((s) => (
                      <option value={s} key={s}>
                        {t(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="link" onClick={() => edit(j)}>
                  {t("Edit")}
                </button>
              </div>
            </div>
          ))}
          <small>{t("Applications are saved on this device.")}</small>
        </>
      )}
    </div>
  )
}
const items = [
  ["Jobs", BriefcaseBusiness],
  ["Share", Link2],
  ["Rewards", Gift],
  ["Support", LifeBuoy],
] as const
export function Career({ cv, account }: { cv: CV; account: () => void }) {
  const [tab, go] = useState<string>("Jobs"),
    [s, load] = useState<MemberStudio>(),
    [note, msg] = useState(""),
    [busy, wait] = useState(false),
    [contact, include] = useState(false),
    [kind, choose] = useState("resume"),
    [agreed, consent] = useState(false)
  const { t } = useLocale()
  useEffect(() => {
    if (new URLSearchParams(location.search).has("ref")) go("Rewards")
    let current = 0
    const sub = client()?.auth.onAuthStateChange((ev, session) => {
      if (ev !== "SIGNED_OUT" && ev !== "INITIAL_SESSION" && ev !== "SIGNED_IN") return
      const n = ++current
      if (!session) {
        load(undefined)
        return
      }
      if (ev === "INITIAL_SESSION" || ev === "SIGNED_IN")
        setTimeout(
          () =>
            studio<MemberStudio>("member")
              .then((x) => {
                if (current === n) load(x)
              })
              .catch((e) => {
                if (current === n) msg(e.message)
              }),
          0,
        )
    })
    return () => {
      current++
      sub?.data.subscription.unsubscribe()
    }
  }, [])
  async function act(op: string, a: unknown = {}, done?: () => void) {
    wait(true)
    msg("")
    try {
      load(await studio<MemberStudio>(op, a))
      done?.()
      msg(t("Saved"))
    } catch (e) {
      msg((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      msg(t("Copied"))
    } catch {
      msg(url)
    }
  }
  const premium = s && ["premium", "lifetime"].includes(s.plan)
  const referral = s ? location.origin + "/?ref=" + s.invitation : ""
  return (
    <div className="career stack">
      <nav className="careerTabs">
        {items.map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              go(name)
              msg("")
            }}
          >
            <Icon />
            {t(name)}
          </button>
        ))}
      </nav>
      {note && (
        <p role="status" className="notice">
          {note}
        </p>
      )}
      {tab === "Jobs" ? (
        <Tracker cv={cv} />
      ) : !s ? (
        <>
          <p>{t("Sign in to use this feature.")}</p>
          <button className="primary" onClick={account}>
            {t("Account")}
          </button>
        </>
      ) : tab === "Share" ? (
        <>
          <h3>{t("Publish a snapshot")}</h3>
          <label className="field">
            {t("Page type")}
            <select
              value={kind}
              onChange={(e) => {
                choose(e.target.value)
                consent(false)
              }}
            >
              <option value="resume">{t("Resume link")}</option>
              <option value="portfolio">{t("Portfolio website")} · Premium</option>
            </select>
          </label>
          <div className="panel stack">
            <b>{cv.title}</b>
            <p>
              {t(
                "Anyone with the link can see your name, role and all sections. Check for private details in your text.",
              )}
            </p>
            <label>
              <input
                type="checkbox"
                checked={contact}
                onChange={(e) => {
                  include(e.target.checked)
                  consent(false)
                }}
              />{" "}
              {t("Include photo and contact information")}
            </label>
            <label>
              <input type="checkbox" checked={agreed} onChange={(e) => consent(e.target.checked)} />{" "}
              {t("I agree to publish this copy.")}
            </label>
            {kind === "portfolio" && !premium ? (
              <button className="secondary" onClick={account}>
                {t("View plans")}
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy || !agreed}
                onClick={() => {
                  const payload = contact
                    ? cv
                    : {
                        ...cv,
                        photo: "",
                        person: {
                          ...cv.person,
                          email: "",
                          phone: "",
                          linkedin: "",
                          city: "",
                          website: "",
                          extra: "",
                        },
                      }
                  act("share", { consent: agreed, kind, payload }, () => consent(false))
                }}
              >
                {t("Create link")}
              </button>
            )}
          </div>
          {s.links.map((l) => (
            <div className="stack panel" key={l.id}>
              <b>
                {l.title} · {l.kind}
              </b>
              <small>{new Date(l.created).toLocaleString()}</small>
              <div className="row wrap between">
                <a href={"/share/" + l.id} className="link" target="_blank" rel="noreferrer">
                  {t("Open")} <ArrowUpRight />
                </a>
                <button className="link" onClick={() => copy(location.origin + "/share/" + l.id)}>
                  <Copy />
                  {t("Copy link")}
                </button>
                <button
                  className="remove"
                  disabled={busy}
                  onClick={() =>
                    confirm("Permanently revoke this public link?") && act("revoke", { id: l.id })
                  }
                >
                  {t("Revoke")}
                </button>
              </div>
            </div>
          ))}
        </>
      ) : tab === "Rewards" ? (
        <>
          <div className="panel stack">
            <b>{t("Invite a friend")}</b>
            <p>
              {s.reward} {t("credits")} + {s.commission}%{" "}
              {t("on a referred member’s first payment.")}
            </p>
            <input className="invite" value={referral} readOnly aria-label="Referral link" />
            <button className="secondary" onClick={() => copy(referral)}>
              <Copy />
              {t("Copy link")}
            </button>
            <p>
              {t("Pending")} {money(s.earnings)} · {t("Paid")} {money(s.paid)}
            </p>
          </div>
          {!s.referred && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const code = String(new FormData(e.currentTarget).get("code")).split("ref=").pop()
                act("claim", { code }, () => localStorage.removeItem("rc:ref"))
              }}
            >
              <label className="field">
                {t("Referral code")}
                <input name="code" required defaultValue={localStorage.getItem("rc:ref") || ""} />
              </label>
              <button disabled={busy} className="secondary">
                {t("Apply referral")}
              </button>
            </form>
          )}
          {s.trialDays > 0 && (
            <button className="primary" disabled={busy} onClick={() => act("trial")}>
              {t("Start Premium trial")} · {s.trialDays} {t("days")} · {s.trialCredits}{" "}
              {t("credits")}
            </button>
          )}
          {s.trial && <p>Premium · {new Date(s.until * 1000).toLocaleDateString()}</p>}
        </>
      ) : (
        <>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              act("ticket", Object.fromEntries(new FormData(form)), () => form.reset())
            }}
          >
            <label className="field">
              {t("Subject")}
              <input required maxLength={120} name="subject" />
            </label>
            <label className="field">
              {t("How can we help?")}
              <textarea required maxLength={3000} rows={4} name="body" />
            </label>
            <button disabled={busy} className="primary">
              {t("Submit ticket")}
            </button>
          </form>
          {s.tickets.map((x) => (
            <div key={x.id} className="panel stack">
              <b>
                {x.subject} · {t(x.closed ? "Closed" : "Open")}
              </b>
              <p>{x.body}</p>
              {x.answer && <blockquote>{x.answer}</blockquote>}
            </div>
          ))}
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={s.marketing}
              onChange={(e) => act("newsletter", { enabled: e.target.checked })}
            />{" "}
            {t("Receive product news by email")}
          </label>
        </>
      )}
      <footer className="row between wrap">
        <LanguageSelect />
        <button className="link" onClick={account}>
          {t("Account")}
        </button>
        <a className="link" href="/blog">
          {t("Blog")}
        </a>
      </footer>
    </div>
  )
}
