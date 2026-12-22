import { published } from "@/lib/public"
import { schema } from "@/lib/resume"
import { notFound } from "next/navigation"
export const dynamic = "force-dynamic"
export const metadata = {
  title: "Shared profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
}
export default async function Share({ params }: { params: Promise<{ id: string }> }) {
  const data = await published<{ kind: string; payload: unknown }>("share", (await params).id)
  const cv = schema.safeParse(data?.payload)
  if (!cv.success || !data) notFound()
  const { person: p, sections, photo, color } = cv.data
  const portfolio = data.kind === "portfolio"
  return (
    <main
      className={"sharedPage " + (portfolio ? "portfolio" : "resume")}
      style={{ "--accent": color } as React.CSSProperties}
    >
      <header>
        {photo && <img src={photo} alt="" />}
        <div>
          <h1 dir="auto">
            {p.first} {p.last}
          </h1>
          <h2 dir="auto">{p.role}</h2>
          <p>
            {[p.city, p.email, p.phone, p.website, p.linkedin, p.extra].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      <div>
        {sections
          .filter((s) => s.text || s.items.some((i) => Object.values(i).some(Boolean)))
          .map((s, i) => (
            <section dir="auto" key={i} className={s.kind}>
              <h2>{s.title}</h2>
              {s.text && <p>{s.text}</p>}
              <div>
                {s.items.map((j, n) => (
                  <article key={n}>
                    <h3>{j.title}</h3>
                    <small>{[j.org, j.city, j.date].filter(Boolean).join(" · ")}</small>
                    <p>{j.body}</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
      </div>
    </main>
  )
}
