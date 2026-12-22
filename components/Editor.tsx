import { useLocale } from "./Locale"
import { useRef, useState } from "react"
import {
  UserRound,
  AlignLeft,
  BriefcaseBusiness,
  GraduationCap,
  Languages,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Shapes,
  Award,
  FolderKanban,
  Trophy,
  FileText,
  Sparkles,
  Camera,
  ArrowDown,
  ArrowUp,
  Gauge,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  ImageUp,
} from "lucide-react"
import {
  CV,
  Entry,
  Section,
  Field,
  fields,
  kinds,
  titles,
  section,
  emptyItem,
  checks,
  fonts,
} from "@/lib/resume"
import { Colors, IconButton } from "./Controls"
const icons = {
  summary: AlignLeft,
  experience: BriefcaseBusiness,
  education: GraduationCap,
  skills: Shapes,
  projects: FolderKanban,
  certifications: Award,
  languages: Languages,
  achievements: Trophy,
  custom: FileText,
}
type Props = { cv: CV; edit: (patch: Partial<CV>) => void }
function FieldInput({
  label,
  value,
  set,
  placeholder = "",
  lines = 0,
  max = 180,
}: {
  label: string
  value: string
  set: (v: string) => void
  placeholder?: string
  lines?: number
  max?: number
}) {
  const { t } = useLocale()
  return (
    <label className="field">
      {t(label)}
      {lines ? (
        <textarea
          rows={lines}
          value={value}
          maxLength={max}
          dir="auto"
          placeholder={placeholder}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <input
          value={value}
          maxLength={max}
          dir="auto"
          placeholder={placeholder}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </label>
  )
}
function Personal({ cv, edit }: { cv: CV; edit: Props["edit"] }) {
  const { t } = useLocale()
  const file = useRef<HTMLInputElement>(null)
  const [more, show] = useState(Boolean(cv.person.extra || cv.person.linkedin))
  const field = (k: Field) => (
    <FieldInput
      label={fields[k]}
      value={cv.person[k]}
      set={(v) => edit({ person: { ...cv.person, [k]: v } })}
    />
  )
  async function photo(f?: File) {
    if (!f) return
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 5 * 1024 * 1024)
      return alert("Choose a JPG, PNG or WebP under 5 MB.")
    try {
      const bitmap = await createImageBitmap(f)
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 500
      const s = Math.min(bitmap.width, bitmap.height)
      const ctx = canvas.getContext("2d")!
      ctx.fillStyle = "white"
      ctx.fillRect(0, 0, 500, 500)
      ctx.drawImage(bitmap, (bitmap.width - s) / 2, (bitmap.height - s) / 2, s, s, 0, 0, 500, 500)
      bitmap.close()
      edit({ photo: canvas.toDataURL("image/jpeg", 0.88) })
    } catch {
      alert("This photo could not be read.")
    }
  }
  return (
    <div className="personal formGrid">
      <div className="photoRow">
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            photo(e.target.files?.[0])
            e.target.value = ""
          }}
        />
        <button
          className="portrait"
          aria-label="Choose photo"
          onClick={() => file.current?.click()}
        >
          {cv.photo ? <img src={cv.photo} alt="Profile" /> : <UserRound />}
          <span>
            <Camera />
          </span>
        </button>
        <div>
          <button className="change" onClick={() => file.current?.click()}>
            {cv.photo ? (
              t("Change photo")
            ) : (
              <>
                <ImageUp /> {t("Upload photo")}
              </>
            )}
          </button>
          {cv.photo && (
            <button className="remove" onClick={() => edit({ photo: "" })}>
              {t("Remove")}
            </button>
          )}
        </div>
      </div>
      <div className="full">{field("role")}</div>
      {field("first")}
      {field("last")}
      {field("email")}
      {field("phone")}
      {field("city")}
      {field("website")}
      {more && (
        <>
          {field("linkedin")}
          {field("extra")}
        </>
      )}
      <button className="link full" onClick={() => show(!more)}>
        {more ? <ChevronUp /> : <Plus />}
        {t(more ? "Hide additional details" : "Add more details")}
      </button>
    </div>
  )
}
export function Editor({ cv, edit, ai }: { ai: (s: Section, index?: number) => void } & Props) {
  const { t } = useLocale()
  const [open, toggle] = useState("personal")
  const [adding, add] = useState(false)
  const [score, details] = useState(false)
  const [drag, setDrag] = useState(-1)
  const list = checks(cv)
  const pct = list.filter(([, ok]) => ok).length * 10
  const update = (s: Section, patch: Partial<Section>) =>
    edit({ sections: cv.sections.map((i) => (i.id === s.id ? { ...i, ...patch } : i)) })
  function move(from: number, to: number) {
    if (from < 0 || from === to) return
    const sections = [...cv.sections]
    sections.splice(to, 0, ...sections.splice(from, 1))
    edit({ sections })
    setDrag(-1)
  }
  function select(id: string) {
    toggle(open === id ? "" : id)
    if (open !== id)
      requestAnimationFrame(() =>
        document.getElementById("section-" + id)?.scrollIntoView({ block: "nearest" }),
      )
  }
  return (
    <>
      <div className="strength">
        <button aria-expanded={score} onClick={() => details(!score)}>
          <span className="row">
            <Gauge />
            {t("Resume strength")}
          </span>
          <b>{pct}%</b>
          <div className="meter">
            <div style={{ width: pct + "%" }} />
          </div>
          <span className="tip">
            {t(score ? "Hide tips" : "View tips")}
            {score ? <ChevronUp /> : <ArrowUpRight />}
          </span>
        </button>
        {score && (
          <div className="checks">
            <p>Each check adds 10 points. This measures completeness, not hiring outcomes.</p>
            {list.map(([label, ok]) => (
              <div key={t(label)}>
                {ok ? <CheckCircle2 color="#0aaa80" /> : <Circle />}
                {t(label)}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="blocks">
        <div className="block" id="section-personal">
          <button
            className="blockHead"
            aria-expanded={open === "personal"}
            onClick={() => select("personal")}
          >
            <span className="tile">
              <UserRound />
            </span>
            {t("Personal details")}
            {open === "personal" ? <ChevronUp /> : <ChevronDown />}
          </button>
          {open === "personal" && <Personal cv={cv} edit={edit} />}
        </div>
        {cv.sections.map((s, index) => {
          const Icon = icons[s.kind],
            expanded = open === s.id
          const isEdu = s.kind === "education",
            isJob = s.kind === "experience"
          return (
            <div
              id={"section-" + s.id}
              className={"block " + (drag === index ? "dragging" : "")}
              key={s.id}
              onDragOver={(e) => {
                e.preventDefault()
              }}
              onDrop={(e) => {
                e.preventDefault()
                move(drag, index)
              }}
            >
              <div className="row sectionHead">
                <button className="blockHead" aria-expanded={expanded} onClick={() => select(s.id)}>
                  <span className="tile">
                    <Icon />
                  </span>
                  <span>{t(s.title || titles[s.kind])}</span>
                  {s.kind === "summary" && (
                    <span className="aiPill">
                      <Sparkles />
                      AI
                    </span>
                  )}
                  {s.items.length > 0 && s.items.some((v) => v.title) && (
                    <small>{s.items.length}</small>
                  )}
                </button>
                <span
                  className="handle"
                  title="Drag to reorder"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", s.id)
                    setDrag(index)
                  }}
                  onDragEnd={() => setDrag(-1)}
                >
                  <GripVertical />
                </span>
                <IconButton label={"Toggle " + s.title} onClick={() => select(s.id)}>
                  {expanded ? <ChevronUp /> : <ChevronDown />}
                </IconButton>
              </div>
              {expanded && (
                <div className="sectionEdit stack">
                  <FieldInput
                    label="Section heading"
                    value={s.title}
                    set={(title) => update(s, { title })}
                  />
                  {!s.items.length && (
                    <>
                      <FieldInput
                        max={15000}
                        label={s.kind === "skills" ? "Skills, separated by commas" : "Text"}
                        value={s.text}
                        lines={s.kind === "summary" ? 6 : 4}
                        set={(text) => update(s, { text })}
                      />
                      <button className="link purple" onClick={() => ai(s)}>
                        <Sparkles />
                        {t("Writing assistant")}
                      </button>
                    </>
                  )}
                  {s.items.map((item, i) => {
                    const change = (k: keyof Entry, v: string) =>
                      update(s, {
                        items: s.items.map((it, j) => (i === j ? { ...it, [k]: v } : it)),
                      })
                    const field = (k: keyof Entry, l: string) => (
                      <FieldInput label={l} value={item[k]} set={(v) => change(k, v)} />
                    )
                    return (
                      <div key={i} className="entry stack">
                        <div className="row between">
                          <b>{item.title || "Entry " + (i + 1)}</b>
                          <IconButton
                            label="Delete entry"
                            onClick={() =>
                              update(s, {
                                items:
                                  s.items.length > 1
                                    ? s.items.filter((_, j) => i !== j)
                                    : [emptyItem()],
                              })
                            }
                          >
                            <Trash2 />
                          </IconButton>
                        </div>
                        <div className="formGrid">
                          {field("title", isEdu ? "Degree" : isJob ? "Job title" : "Title")}
                          {field("org", isEdu ? "School" : isJob ? "Company" : "Organization")}
                          {field("city", "Location")}
                          {field("date", "Dates")}
                        </div>
                        <FieldInput
                          label="Highlights · one bullet per line"
                          lines={5}
                          max={10000}
                          value={item.body}
                          set={(v) => change("body", v)}
                        />
                        <button className="link purple" onClick={() => ai(s, i)}>
                          <Sparkles />
                          {t("Writing assistant")}
                        </button>
                      </div>
                    )
                  })}
                  {!!s.items.length && (
                    <button
                      className="link"
                      onClick={() => update(s, { items: [...s.items, emptyItem()] })}
                      disabled={s.items.length >= 50}
                    >
                      <Plus />
                      {t("Add entry")}
                    </button>
                  )}
                  <div className="row">
                    <IconButton
                      disabled={index === 0}
                      label="Move section up"
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      disabled={index === cv.sections.length - 1}
                      label="Move section down"
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                    <button
                      className="remove row"
                      style={{ marginLeft: "auto" }}
                      onClick={() =>
                        edit({ sections: cv.sections.filter((item) => item.id !== s.id) })
                      }
                    >
                      <Trash2 />
                      {t("Remove section")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {cv.sections.length < 25 && (
          <button className="secondary" onClick={() => add(!adding)}>
            <Plus />
            {t("Add section")}
          </button>
        )}
        {adding && (
          <div className="formGrid">
            {kinds
              .filter((k) => k === "custom" || !cv.sections.some((s) => s.kind === k))
              .map((k) => (
                <button
                  key={k}
                  className="secondary"
                  onClick={() => {
                    const s = section(k)
                    edit({ sections: [...cv.sections, s] })
                    add(false)
                    select(s.id)
                  }}
                >
                  {t(titles[k])}
                </button>
              ))}
          </div>
        )}
      </div>
    </>
  )
}
const labels: Record<string, string[]> = {
  English: kinds.map((k) => titles[k]),
  Español: [
    "Perfil profesional",
    "Experiencia laboral",
    "Formación",
    "Habilidades",
    "Proyectos",
    "Certificaciones",
    "Idiomas",
    "Logros",
  ],
  Français: [
    "Profil professionnel",
    "Expérience professionnelle",
    "Formation",
    "Compétences",
    "Projets",
    "Certifications",
    "Langues",
    "Réalisations",
  ],
  Deutsch: [
    "Kurzprofil",
    "Berufserfahrung",
    "Ausbildung",
    "Kenntnisse",
    "Projekte",
    "Zertifikate",
    "Sprachen",
    "Erfolge",
  ],
  Português: [
    "Perfil profissional",
    "Experiência profissional",
    "Educação",
    "Competências",
    "Projetos",
    "Certificações",
    "Idiomas",
    "Conquistas",
  ],
}
export function Design({ cv, edit }: Props) {
  const { t } = useLocale()
  return (
    <div className="stack settings">
      <h2>{t("Design settings")}</h2>
      <label className="field">
        {t("Change standard section headings")}
        <select
          value=""
          onChange={(e) => {
            const lang = e.target.value
            if (lang)
              edit({
                sections: cv.sections.map((s) => ({
                  ...s,
                  title: labels[lang][kinds.indexOf(s.kind)] || s.title,
                })),
              })
          }}
        >
          <option value="" disabled>
            {t("Choose a language")}
          </option>
          {Object.keys(labels).map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <b>{t("Accent color")}</b>
      <Colors custom color={cv.color} set={(color) => edit({ color })} />
      <label className="field">
        {t("Font family")}
        <select value={cv.font} onChange={(e) => edit({ font: e.target.value as CV["font"] })}>
          {fonts.map((f) => (
            <option key={f} value={f}>
              {f.replace(" Variable", "")}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ["size", "Font size", 12, 19, 1],
          ["space", "Line spacing", 1.2, 1.9, 0.01],
          ["margin", "Page margins", 24, 80, 1],
        ] as const
      ).map(([k, label, min, max, step]) => (
        <label className="field" key={k}>
          {t(label)} · {cv[k]}
          {k !== "space" && " px"}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={cv[k]}
            onChange={(e) => edit({ [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      <label className="field">
        {t("Paper size")}
        <select
          value={cv.format}
          onChange={(e) => edit({ format: e.target.value as CV["format"] })}
        >
          <option>A4</option>
          <option value="Letter">US Letter</option>
        </select>
      </label>
      <button
        className="secondary"
        onClick={() =>
          edit({
            font: "Inter Variable",
            size: 15,
            space: 1.52,
            margin: 51,
            format: "A4",
            color: "#2e5be8",
          })
        }
      >
        {t("Reset formatting")}
      </button>
    </div>
  )
}
