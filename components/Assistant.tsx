import { useLocale } from "./Locale"
import { useState, useEffect } from "react"
import { client } from "@/lib/cloud"
import { vendors, ModelOption, tasks } from "@/lib/ai"
import { CV, toText, section } from "@/lib/resume"
import { AtsReport, tailor, translationFields, translated } from "./Insights"
import { Sparkles } from "lucide-react"
import { download } from "@/lib/files"
export function Assistant({
  cv,
  edit,
  target,
  account,
}: {
  cv: CV
  edit: (p: Partial<CV>) => void
  target?: { id: string; i?: number }
  account: () => void
}) {
  const { t } = useLocale()
  const selected = cv.sections.find((s) => s.id === target?.id)
  const [task, set] = useState<string>(
    selected
      ? target?.i !== undefined
        ? "Experience bullets"
        : selected.kind === "summary"
          ? tasks[0]
          : selected.kind === "skills"
            ? tasks[3]
            : tasks[2]
      : tasks[0],
  )
  const [job, jobSet] = useState(""),
    [consent, agree] = useState(false),
    [result, out] = useState(""),
    [error, warn] = useState(""),
    [busy, load] = useState(false)
  const [options, update] = useState<{
    models: ModelOption[]
    credits: number
    plan: string
    fallback?: boolean
  }>()
  const [selection, select] = useState(""),
    [reload, refresh] = useState(0)
  const [backup, setBackup] = useState(""),
    [language, translate] = useState("French"),
    [usedBackup, mark] = useState(false),
    [source, remember] = useState("")
  const [problem, notice] = useState("")
  useEffect(() => {
    const cloud = client()
    if (!cloud) return
    let current = 0
    const {
      data: { subscription },
    } = cloud.auth.onAuthStateChange((event, session) => {
      const seq = ++current
      const token = session?.access_token
      if (!token) {
        update(undefined)
        select("")
        agree(false)
        return
      }
      fetch("/api/assist/options", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      })
        .then(async (r) => {
          const data = await r.json()
          if (seq !== current) return
          if (!r.ok) throw Error(data.error)
          notice("")
          update(data)
          select((last) => (data.models.some((m: ModelOption) => m.version === last) ? last : ""))
        })
        .catch(() => {
          if (seq === current) {
            notice("AI models could not load. Try refreshing or use a local draft.")
            update(undefined)
            select("")
          }
        })
    })
    return () => {
      current++
      subscription.unsubscribe()
    }
  }, [reload])
  const model = options?.models.find((m) => m.version === selection)
  const local = task === tasks[6] || !model
  const alternate = options?.fallback
    ? options.models.find(
        (m) => m.version === backup && m.provider !== model?.provider && m.cost <= options.credits,
      )
    : undefined
  const targeting = task === "Tailor resume"
  const isTranslation = task === "Translate resume"
  const structured = targeting || isTranslation
  const advanced = tasks.slice(7).some((t) => task === t)
  const access =
    task === "Interview practice"
      ? ["premium", "lifetime"].includes(options?.plan || "")
      : task === "Cover letter" && model
        ? options?.plan !== "free"
        : true
  const insufficient = !!model && !!options && options.credits < model.cost
  const kind =
    task === tasks[0] || task === "Tailor resume"
      ? "summary"
      : task === tasks[1]
        ? "experience"
        : task === tasks[3]
          ? "skills"
          : undefined
  const s =
    (kind && kind !== selected?.kind ? cv.sections.find((s) => s.kind === kind) : selected) ||
    cv.sections.find((s) => s.kind === (kind || "summary"))
  const index = s === selected ? target?.i || 0 : 0
  const item = s?.items[index]
  const original = item?.body || s?.text || ""
  const p = cv.person
  const terms = [...new Set(job.toLowerCase().match(/[\p{L}][\p{L}+#.-]{3,}/gu) || [])].filter(
    (v) =>
      ![
        "that",
        "this",
        "with",
        "from",
        "will",
        "your",
        "have",
        "they",
        "their",
        "work",
        "into",
        "about",
        "role",
        "team",
        "looking",
        "experience",
        "skills",
      ].includes(v),
  )
  const words = new Set(
    toText(cv)
      .toLowerCase()
      .match(/[\p{L}][\p{L}+#.-]{3,}/gu),
  )
  const matched = terms.filter((t) => words.has(t))
  function draft() {
    const role = p.role || "[Job title]"
    const skills = cv.sections
      .find((s) => s.kind === "skills")
      ?.text.split(",")
      .slice(0, 3)
      .join(", ")
    const work = cv.sections.find((s) => s.kind === "experience")?.items[0]
    const highlight = work?.body.split("\n")[0] || ""
    const summary = role + (skills ? " with skills in " + skills : "") + ". " + highlight
    if (task === tasks[0]) return summary
    if (task === tasks[1])
      return original
        ? original
            .split("\n")
            .map((t) =>
              t
                .trim()
                .replace(/^[•-]\s*/, "")
                .replace(/^responsible for /i, "")
                .replace(/^./, (v) => v.toUpperCase())
                .replace(/([^.!?])$/, "$1."),
            )
            .join("\n")
        : "[Action verb] [what you did], resulting in [measurable outcome]."
    if (task === tasks[2])
      return original
        .trim()
        .replace(/[ \t]+/g, " ")
        .replace(/ +([,.!?])/g, "$1")
        .replace(/(^|[.!?]\s+)([a-z])/g, (t) => t.toUpperCase())
    if (task === tasks[3])
      return (
        [original, ...terms.filter((t) => !words.has(t)).slice(0, 6)].filter(Boolean).join(", ") ||
        "[Add skills you can demonstrate]"
      )
    if (task === tasks[4])
      return (
        "Dear Hiring Manager,\n\nI am applying for the " +
        role +
        " position. " +
        (skills ? "My background includes " + skills + ". " : "") +
        highlight +
        "\n\n[Explain why this company interests you and connect one example to the role.]\n\nThank you for considering my application. I would welcome the opportunity to discuss my work.\n\nSincerely,\n" +
        p.first +
        " " +
        p.last
      )
    return [
      !highlight
        ? "Add a concrete example of your work."
        : !/[0-9]/.test(highlight)
          ? "Quantify your first accomplishment where possible."
          : "Your first accomplishment includes a number. Explain why it mattered.",
      !skills
        ? "Add relevant skills."
        : "Check that each listed skill appears in your work examples.",
      "Check dates and contact details before sending.",
    ].join("\n")
  }
  async function run() {
    warn("")
    if (local) {
      if (advanced) return
      out(draft())
      return
    }
    if (!model || !consent || insufficient) return
    load(true)
    try {
      const token = (await client()?.auth.getSession())?.data.session?.access_token
      if (!token) throw Error("Sign in under Account first.")
      const fields = targeting ? tailor(cv).values : []
      if (targeting && !fields.some((x) => x.trim()))
        throw Error("Add a summary, skills or work experience first.")
      const payload = targeting
        ? JSON.stringify(fields)
        : isTranslation
          ? JSON.stringify(translationFields(cv))
          : toText(cv).slice(0, 12000)
      if (payload.length > 12000)
        throw Error("Shorten the resume before using this tool (12,000 characters maximum).")
      remember(JSON.stringify(cv))
      const res = await fetch("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          task,
          id: model.id,
          version: model.version,
          consent,
          resume: payload,
          language,
          fallback: alternate ? { id: alternate.id, version: alternate.version } : undefined,
          original: targeting
            ? toText(cv).slice(0, 5000)
            : isTranslation
              ? ""
              : original.slice(0, 5000),
          job: isTranslation ? "" : job,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw Error(data.error)
      update((prev) => prev && { ...prev, credits: data.credits })
      if (isTranslation) translated(cv, JSON.parse(data.text))
      if (targeting) tailor(cv, JSON.parse(data.text))
      mark(!!data.backup)
      out(data.text)
    } catch (e) {
      warn((e as Error).message)
      refresh((n) => n + 1)
    } finally {
      load(false)
      agree(false)
    }
  }
  function apply() {
    if (source && !local && JSON.stringify(cv) !== source) {
      warn("Resume changed. Generate again to avoid replacing recent edits.")
      return
    }
    if (structured) {
      try {
        edit(targeting ? tailor(cv, JSON.parse(result)).cv : translated(cv, JSON.parse(result)))
        out("")
        warn("Changes applied. Use Undo to revert.")
      } catch {
        warn("Check field lengths before applying.")
      }
      return
    }
    const dest = s || section(kind || "summary")
    const changed = dest.items.length
      ? { ...dest, items: dest.items.map((v, i) => (i === index ? { ...v, body: result } : v)) }
      : { ...dest, text: result }
    edit({
      sections: s
        ? cv.sections.map((v) => (v.id === s.id ? changed : v))
        : [...cv.sections, changed],
    })
    out("")
    warn("Changes applied. Use Undo to revert.")
  }
  return (
    <div className="stack assistant">
      <h2>{t("Writing assistant")}</h2>
      <p>
        {advanced
          ? "Select a model on your plan. Review each suggestion before using it."
          : local
            ? "Local writing templates and keyword checks use no credits. Resume text stays in your browser."
            : "Review the draft before applying it. Only successful generations use credits."}
      </p>
      <label className="field">
        {t("Tool")}
        <select
          disabled={busy}
          value={task}
          onChange={(e) => {
            set(e.target.value)
            mark(false)
            remember("")
            agree(false)
            out("")
            warn("")
          }}
        >
          {tasks.map((v) => (
            <option key={v} value={v}>
              {t(v)}
            </option>
          ))}
        </select>
      </label>
      {task !== tasks[6] && (
        <div className="stack aiOptions">
          {options && (
            <div className="between">
              <b>{options.plan} plan</b>
              <span>
                {options.credits} {options.credits === 1 ? "credit" : "credits"} left
              </span>
            </div>
          )}
          {options?.models.length ? (
            <label className="field">
              Writing model
              <select
                value={selection}
                disabled={busy}
                onChange={(e) => {
                  select(e.target.value)
                  setBackup("")
                  mark(false)
                  agree(false)
                  warn("")
                  out("")
                }}
              >
                <option value="">{advanced ? "Choose a model" : "Local draft · free"}</option>
                {options.models.map((m) => (
                  <option key={m.id} value={m.version}>
                    {vendors[m.provider].name} · {m.model} · {m.cost}{" "}
                    {m.cost === 1 ? "credit" : "credits"}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>
              {problem ||
                (options
                  ? "No AI models are enabled for this plan."
                  : "Sign in to see AI models available on your plan.")}
            </p>
          )}
          <div className="between">
            <button className="link" onClick={account}>
              {t("Account & credits")}
            </button>
            {(options || problem) && (
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  agree(false)
                  refresh((n) => n + 1)
                }}
              >
                Refresh
              </button>
            )}
          </div>
          {model &&
            options?.fallback &&
            options.models.some(
              (m) => m.provider !== model.provider && m.cost <= options.credits,
            ) && (
              <label className="field">
                Automatic fallback
                <select
                  value={backup}
                  disabled={busy}
                  onChange={(e) => {
                    setBackup(e.target.value)
                    agree(false)
                  }}
                >
                  <option value="">Off</option>
                  {options.models
                    .filter((m) => m.provider !== model.provider && m.cost <= options.credits)
                    .map((m) => (
                      <option key={m.id} value={m.version}>
                        {vendors[m.provider].name} · {m.model} · {m.cost} credits
                      </option>
                    ))}
                </select>
                <small>
                  If the first provider fails, credits are returned before the backup runs.
                </small>
              </label>
            )}
          {!access && (
            <p className="error">
              {task === "Interview practice"
                ? "Requires Premium or Lifetime."
                : "AI cover letters require a paid plan."}
            </p>
          )}
          {insufficient && (
            <p className="error">
              You need more credits for this model. Choose another model or use a local draft.
            </p>
          )}
        </div>
      )}
      {isTranslation ? (
        <label className="field">
          {t("Translate to")}
          <select
            disabled={busy}
            value={language}
            onChange={(e) => {
              translate(e.target.value)
              out("")
              agree(false)
            }}
          >
            {["English", "French", "Arabic", "Spanish", "German", "Portuguese", "Italian"].map(
              (l) => (
                <option key={l}>{l}</option>
              ),
            )}
          </select>
        </label>
      ) : (
        <label className="field">
          {t("Job description")}
          {task !== tasks[6] && task !== "Tailor resume" ? " (optional)" : ""}
          <textarea
            rows={5}
            maxLength={5000}
            value={job}
            disabled={busy}
            onChange={(e) => {
              jobSet(e.target.value)
              agree(false)
            }}
          />
        </label>
      )}
      {task === tasks[6] ? (
        <>
          <h2>
            {terms.length ? Math.round((matched.length / terms.length) * 100) : 0}% keyword match
          </h2>
          <p>
            {matched.length} of {terms.length} distinct job keywords appear in the resume. This
            simple comparison omits short words and common terms.
          </p>
          <AtsReport cv={cv} matched={matched} total={terms.length} />
          <b>Missing keywords</b>
          <p>{terms.filter((t) => !words.has(t)).join(", ") || "None"}</p>
        </>
      ) : (
        <>
          {!local && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => agree(e.target.checked)}
                />{" "}
                I agree to send my role, resume sections and job description to{" "}
                {model && vendors[model.provider].name}
                {alternate ? " and, on failure, " + vendors[alternate.provider].name : ""} for this
                task.
              </label>
            </>
          )}
          <button
            className="primary"
            onClick={run}
            disabled={
              busy ||
              !access ||
              (advanced && local) ||
              (task === "Tailor resume" && !job.trim()) ||
              (!local && (!consent || insufficient))
            }
          >
            <Sparkles />
            {busy
              ? "Writing…"
              : local
                ? advanced
                  ? t("Choose a cloud model")
                  : t("Create local draft")
                : "Generate · " + model?.cost + (model?.cost === 1 ? " credit" : " credits")}
          </button>
          {result && (
            <>
              <label className="field">
                {structured
                  ? "Review all changed fields before applying."
                  : "Review and edit · only keep accurate details"}
                {usedBackup && <small>Generated by the backup model.</small>}
                {structured ? (
                  <div className="translation" dir="auto">
                    {JSON.parse(result).join("\n")}
                  </div>
                ) : (
                  <textarea
                    maxLength={10000}
                    rows={8}
                    value={result}
                    onChange={(e) => out(e.target.value)}
                  />
                )}
              </label>
              {(tasks as readonly string[]).indexOf(task) < 4 ||
              task === "Tailor resume" ||
              isTranslation ? (
                <button className="primary" onClick={apply}>
                  {targeting
                    ? "Apply tailored resume"
                    : isTranslation
                      ? "Apply translated resume"
                      : "Apply to " + (item?.title || s?.title || kind || "summary")}
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => download(new Blob([result]), task + ".txt")}
                >
                  {t("Save text")}
                </button>
              )}
            </>
          )}
          {error && <p role="status">{error}</p>}
        </>
      )}
    </div>
  )
}
