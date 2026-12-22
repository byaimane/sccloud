import type { CV, Field } from "@/lib/resume"
import type { CSSProperties } from "react"
const contacts: [Field, string][] = [
  ["email", "M3 5h18v14H3z M3 6l9 7 9-7"],
  ["phone", "M5 3h4l1 5-2 2q2 5 6 6l2-2 5 1v4q0 3-5 2Q4 18 3 6q0-3 2-3Z"],
  ["city", "M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12ZM15 10a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z"],
  ["website", "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z"],
  ...(["linkedin", "extra"] as const).map(
    (k) =>
      [k, "M9 15l6-6M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3"] as [Field, string],
  ),
]
export function dimensions(c: CV) {
  return c.format === "A4" ? [794, 1122] : [816, 1056]
}
export function Paper({ cv }: { cv: CV }) {
  const { person: p, sections, template: t, color } = cv
  const style = {
    "--accent": color,
    "--pad": cv.margin + "px",
    fontFamily: cv.font + ", sans-serif",
    fontSize: cv.size,
    lineHeight: cv.space,
  } as CSSProperties
  const [w, h] = dimensions(cv)
  const photo = cv.photo && !["ATS", "Minimalist", "Academic"].includes(t)
  const name = [p.first, p.last].filter(Boolean).join(" ")
  return (
    <article className="paper" data-design={t} style={{ ...style, width: w, height: h }}>
      <div className="paperFlow">
        <div className="cvIntro">
          <div className="cvHead">
            {photo && <img src={cv.photo} alt="" className="cvPhoto" />}
            <div>
              <h1>{name || "Your name"}</h1>
              {p.role && <div className="role">{p.role}</div>}
            </div>
          </div>
          <div className="contacts">
            {contacts.map(
              ([key, Icon]) =>
                p[key] && (
                  <span key={key}>
                    {t !== "ATS" && (
                      <svg
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      >
                        <path d={Icon} />
                      </svg>
                    )}
                    {p[key]}
                  </span>
                ),
            )}
          </div>
        </div>
        {sections.map((s) => {
          const items = s.items.filter((i) => Object.values(i).some((a) => a.trim()))
          if (!s.text.trim() && !items.length) return null
          const tags =
            s.kind === "skills" && !["Classic", "Minimalist", "ATS", "Academic"].includes(t)
          return (
            <section key={s.id}>
              {s.title && <h2>{s.title}</h2>}
              {s.text.trim() &&
                (tags ? (
                  <div className="tags">
                    {s.text
                      .split(",")
                      .filter((v) => v.trim())
                      .map((v, i) => (
                        <span key={i}>{v.trim()}</span>
                      ))}
                  </div>
                ) : (
                  <p>{s.text}</p>
                ))}
              {items.map((v, i) => (
                <div className="cvItem" key={i}>
                  <div className="job">
                    <div>
                      <strong>{v.title}</strong>
                      <span>{v.date}</span>
                    </div>
                    {(v.org || v.city) && (
                      <div className="org">
                        <b>{v.org}</b>
                        {v.org && v.city && <i />}
                        {v.city}
                      </div>
                    )}
                  </div>
                  {v.body.trim() && (
                    <ul>
                      {v.body
                        .split("\n")
                        .filter((x) => x.trim())
                        .map((x, j) => (
                          <li key={j}>{x.replace(/^[•*-]\s*/, "")}</li>
                        ))}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </article>
  )
}
