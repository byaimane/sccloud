import { CV, schema, toText } from "@/lib/resume"
import { CheckCircle2, AlertCircle } from "lucide-react"
function transform(cv: CV, next: (v: string) => string) {
  return {
    ...cv,
    person: { ...cv.person, role: next(cv.person.role) },
    sections: cv.sections.map((s) => ({
      ...s,
      title: next(s.title),
      text: next(s.text),
      items: s.items.map((i) => ({ ...i, title: next(i.title), body: next(i.body) })),
    })),
  }
}
export function translationFields(cv: CV) {
  const arr: string[] = []
  transform(cv, (s) => {
    arr.push(s)
    return s
  })
  return arr
}
export function translated(cv: CV, arr: string[]) {
  let i = 0
  const changed = transform(cv, () => arr[i++])
  if (i !== arr.length) throw Error("Missing fields")
  return schema.parse(changed)
}
// Only prose changes. Job titles, employers, dates and personal details stay untouched.
export function tailor(cv: CV, replacements?: string[]) {
  const values: string[] = []
  function value(text: string) {
    const i = values.length
    values.push(text)
    return replacements ? replacements[i] : text
  }
  const sections = cv.sections.map((s) => {
    if (s.kind === "summary" || s.kind === "skills") return { ...s, text: value(s.text) }
    if (s.kind === "experience" || s.kind === "projects")
      return { ...s, items: s.items.map((it) => ({ ...it, body: value(it.body) })) }
    return s
  })
  if (replacements && replacements.length !== values.length)
    throw Error("Returned fields do not match.")
  return { cv: schema.parse({ ...cv, sections }), values }
}
export function AtsReport({ cv, matched, total }: { cv: CV; matched: string[]; total: number }) {
  const history = cv.sections.filter((s) => s.kind === "experience").flatMap((s) => s.items)
  const skills = cv.sections.find((s) => s.kind === "skills")?.text
  const checks: [boolean, string, string][] = [
    [
      !!cv.person.email.match(/.+@.+\..+/) && !!cv.person.phone,
      "Contact details",
      "Include an email and phone number.",
    ],
    [!!cv.person.role.trim(), "Target role", "Add the job title you’re applying for."],
    [!!skills?.trim(), "Skills", "List relevant skills you can demonstrate."],
    [
      !!history.length && history.every((i) => i.title && i.org && i.date),
      "Work history",
      "Include role, employer and dates for each position.",
    ],
    [
      history.some((i) => /\d/.test(i.body)),
      "Measurable outcomes",
      "Add a verified result with a number.",
    ],
    [
      ["ATS", "Minimalist", "Academic"].includes(cv.template),
      "Simple layout",
      "Try a single-column template without a photo.",
    ],
    [
      toText(cv).split(/\s+/).length >= 120,
      "Resume detail",
      "Give more context for your responsibilities and impact.",
    ],
  ]
  const score = Math.round((100 * checks.filter((c) => c[0]).length) / checks.length)
  return (
    <section className="atsReport stack">
      <h3>ATS readiness · {score}%</h3>
      <progress value={score} max={100} />
      {checks.map(([ok, name, hint]) => (
        <div className="row" key={name}>
          {ok ? <CheckCircle2 color="#099c76" /> : <AlertCircle color="#b06918" />}
          <div>
            <b>{name}</b>
            {!ok && <p>{hint}</p>}
          </div>
        </div>
      ))}
      <small>Checklist estimate only. Employer screening systems vary.</small>
      {total > 0 && (
        <>
          <b>Matched terms</b>
          <p>{matched.join(", ") || "None"}</p>
        </>
      )}
    </section>
  )
}
