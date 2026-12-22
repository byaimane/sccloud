"use client"
import { useState } from "react"
import { ArrowRight, Check, PenLine, FileDown, PanelsTopLeft } from "lucide-react"
import { Gallery, Logo } from "@/components/Controls"
import { Paper } from "@/components/Paper"
import { sample } from "@/lib/resume"
import "./home.css"
import { price as displayPrice, describe } from "@/lib/console"
import { useCatalog } from "@/lib/useCatalog"
const answers = [
  [
    "Can I try it without signing up?",
    "Yes. The guest editor runs in your browser with all templates, a rule-based writing assistant and free exports. Download a JSON backup to keep a portable copy.",
  ],
  [
    "Will my CV work with recruiting software?",
    "The ATS template uses one column, standard headings and selectable text. Check your PDF by copying it into a text editor. Parsing varies by employer.",
  ],
  [
    "How do I start from scratch?",
    "In the editor, open My resumes and choose New resume. You can also import text from an existing PDF or Word document.",
  ],
  [
    "What does the score mean?",
    "Resume strength measures ten completeness checks. Job match compares your text with keywords in a job description. Neither score predicts interview chances.",
  ],
]
export default function Home() {
  const { plans } = useCatalog()
  const [selected, set] = useState(sample.template)
  return (
    <main className="home">
      <header className="row between">
        <Logo />
        <div className="row">
          <a href="#templates">Templates</a>
          <a href="#plans">Pricing</a>
          <a href="#faq">FAQ</a>
        </div>
        <a href="/" className="primary">
          Open editor <ArrowRight />
        </a>
      </header>
      <div className="hero">
        <div>
          <div className="eyebrow">Online resume builder</div>
          <h1>
            Build a job-winning resume <em>in minutes.</em>
          </h1>
          <p>
            Turn your experience into a polished CV. Edit a real example, see every change live and
            export a PDF you can send today.
          </p>
          <a className="primary" href="/">
            Create my resume <ArrowRight />
          </a>
          <small>No account required</small>
        </div>
        <div className="demo">
          <div>
            <Paper cv={sample} />
          </div>
        </div>
      </div>
      <div className="steps">
        {[PanelsTopLeft, PenLine, FileDown].map((Icon, i) => (
          <div key={i}>
            <Icon />
            <h3>{["Pick a layout", "Tell your story", "Export your CV"][i]}</h3>
            <p>
              {
                [
                  "Start with any of 12 editable designs.",
                  "Add concrete achievements and check for missing details.",
                  "Choose a print-ready PDF or editable Word file.",
                ][i]
              }
            </p>
          </div>
        ))}
      </div>
      <section id="templates">
        <h2>Find your style</h2>
        <Gallery
          cv={{ ...sample, template: selected }}
          select={(t) => {
            set(t)
            location.assign("/?template=" + encodeURIComponent(t))
          }}
        />
      </section>
      <section id="plans">
        <h2>Cloud plans</h2>
        <p>Preview pricing in USD. Guest editing is free. Live billing is off.</p>
        <div className="steps">
          {plans
            .filter((p) => p.enabled)
            .map((plan) => (
              <div key={plan.id}>
                <h3>{plan.name}</h3>
                <b>{displayPrice(plan)}</b>
                {describe(plan).map((f) => (
                  <p key={f}>
                    <Check />
                    {f}
                  </p>
                ))}
                <a className="secondary" href={plan.id === "free" ? "/" : "/?account"}>
                  {plan.id === "free" ? "Try for free" : "View account options"}
                </a>
              </div>
            ))}
        </div>
      </section>
      <section>
        <h2>Examples of strong resume bullets</h2>
        <p>
          Give the reader a clear action, the work involved and an outcome. Use figures you can
          explain in an interview.
        </p>
        {[
          [
            "Product designer",
            "Redesigned the first-use checklist after eight customer interviews, increasing account activation by 12%.",
          ],
          [
            "Software engineer",
            "Added regression tests to the checkout flow and cut release verification from two hours to 20 minutes.",
          ],
          [
            "Recent graduate",
            "Organized weekly study groups for 15 classmates and published a shared library of practice questions.",
          ],
        ].map(([role, example]) => (
          <details key={role}>
            <summary>{role}</summary>
            <p>{example}</p>
          </details>
        ))}
      </section>
      <section id="faq">
        <h2>Common questions</h2>
        {answers.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section id="privacy">
        <h2>Privacy and terms</h2>
        <p>
          Guest drafts and export history stay in local storage until you delete them or clear site
          data. PDF download sends the current CV to the rendering server for processing. Use Print
          for an entirely local PDF. Cloud backups, authentication, AI tools and test checkout use
          Supabase, your selected AI provider and Stripe or PayPal when configured. AI drafts share
          your role, resume sections and job description only after consent. No advertising or
          analytics cookies are used.
        </p>
        <p>
          This demo is provided as is. Use content you have permission to share. Check every claim
          before sending your resume. Sample details are fictional and the portrait is AI-generated.
          Hiring outcomes are never guaranteed.
        </p>
      </section>
      <footer className="row between">
        <Logo />
        <a href="#privacy">Privacy & terms</a>
        <a href="/admin">Admin dashboard</a>
        {process.env.NEXT_PUBLIC_CONTACT_EMAIL && (
          <a href={"mailto:" + process.env.NEXT_PUBLIC_CONTACT_EMAIL}>Contact</a>
        )}
      </footer>
    </main>
  )
}
