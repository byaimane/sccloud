"use client"
import { useEffect, useState, useRef, useLayoutEffect } from "react"
import {
  CloudCheck,
  CloudOff,
  FolderOpen,
  PenLine,
  Undo2,
  Redo2,
  Download,
  ChevronDown,
  FileText,
  PanelsTopLeft,
  Palette,
  Sparkles,
  FileDown,
  Printer,
  Eye,
  Plus,
  Trash2,
  Copy,
  UserCircle,
  Sun,
  Moon,
  Upload,
  Check,
  LoaderCircle,
} from "lucide-react"
import { CV, Section, sample, blank, schema, styleFor } from "@/lib/resume"
import { Career } from "@/components/Career"
import { BriefcaseBusiness } from "lucide-react"
import { useLocale } from "@/components/Locale"
import { Gallery, Logo, Modal, IconButton } from "@/components/Controls"
import { Editor, Design } from "@/components/Editor"
import { Preview } from "@/components/Preview"
import { Paper } from "@/components/Paper"
import { Assistant } from "@/components/Assistant"
import { Account } from "@/components/Account"
import { download, exportFile, importFile } from "@/lib/files"
const tabs = [
  ["Content", FileText],
  ["Templates", PanelsTopLeft],
  ["Design", Palette],
  ["AI Tools", Sparkles],
] as const
const key = "resumecraft:v1"
type Library = { active: string; docs: CV[]; dark: boolean; history: string[] }
const initial: Library = { active: sample.id, docs: [sample], dark: false, history: [] }
export default function Builder() {
  const { t } = useLocale()
  const [library, save] = useState(initial)
  const [ready, init] = useState(false),
    [saved, status] = useState("Saved")
  const { docs, active, dark, history } = library
  const cv = docs.find((d) => d.id === active) || docs[0]
  const [past, setPast] = useState<CV[]>([]),
    [future, setFuture] = useState<CV[]>([])
  const [tab, setTab] = useState("Content"),
    [popup, show] = useState("")
  const [mobile, view] = useState(false),
    [full, expand] = useState(false)
  const [busy, loading] = useState(""),
    [error, warn] = useState("")
  const [target, setTarget] = useState<{ id: string; i?: number }>()
  const upload = useRef<HTMLInputElement>(null)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key)
      const lib: Library = raw ? JSON.parse(raw) : { ...initial }
      if (!lib.docs?.length) throw Error()
      lib.docs = lib.docs.map((d) => schema.parse(d))
      const params = new URLSearchParams(location.search)
      const template = params.get("template")
      if (template && schema.shape.template.safeParse(template).success) {
        const next = { ...sample, ...styleFor(template as CV["template"]), id: crypto.randomUUID() }
        lib.docs = [next, ...lib.docs]
        lib.active = next.id
        window.history.replaceState(null, "", "/")
      }
      if (params.get("ref")?.match(/^[a-f0-9-]{36}$/i)) {
        localStorage.setItem("rc:ref", params.get("ref")!)
        show("Career hub")
      }
      if (params.has("account") || location.hash.includes("access_token")) show("Account")
      save(lib)
      init(true)
    } catch {
      status("Unsaved")
      warn("Browser storage unavailable or unreadable. Export before leaving this page.")
    }
  }, [])
  useLayoutEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(key, JSON.stringify(library))
      status("Saved")
    } catch {
      status("Unsaved")
      warn("Out of browser storage. Export a copy before leaving.")
    }
  }, [library, ready])
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (popup) show("")
        else expand(false)
      }
    }
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [popup])
  function replace(next: CV) {
    save((l) => ({ ...l, docs: l.docs.map((d) => (d.id === cv.id ? next : d)) }))
  }
  function edit(patch: Partial<CV>) {
    setPast([...past.slice(-59), cv])
    setFuture([])
    replace({ ...cv, ...patch })
  }
  function open(next: CV, all = docs) {
    save({
      ...library,
      active: next.id,
      docs: all.some((d) => d.id === next.id) ? all : [next, ...all],
    })
    setPast([])
    setFuture([])
    show("")
    setTab("Content")
    view(false)
    expand(false)
    setTarget(undefined)
  }
  function remove(d: CV) {
    if (!confirm("Delete “" + d.title + "” from this browser?")) return
    const all = docs.filter((v) => v.id !== d.id)
    open(cv.id === d.id ? all[0] || blank() : cv, all)
  }
  function assistant(s: Section, i?: number) {
    setTarget({ id: s.id, i })
    setTab("AI Tools")
  }
  async function exporting(format: string) {
    show("")
    if (format === "Print") {
      window.print()
      return
    }
    loading("Exporting")
    try {
      const blob = await exportFile(cv, format)
      download(blob, (cv.title || "resume") + "." + format.toLowerCase())
      save((l) => ({
        ...l,
        history: [
          cv.title + " · " + format + " · " + new Date().toLocaleDateString(),
          ...l.history,
        ].slice(0, 30),
      }))
    } catch (e) {
      warn((e as Error).message)
    } finally {
      loading("")
    }
  }
  const sidebar = useRef<HTMLElement>(null)
  useEffect(() => {
    sidebar.current?.scrollTo(0, 0)
  }, [tab, cv.id])
  return (
    <>
      <style>{"@page {size:" + cv.format + "; margin:" + cv.margin + "px}"}</style>
      <div
        className={
          "workspace " +
          (dark ? "dark " : "") +
          (full ? "fullscreen " : "") +
          (mobile ? "mobilePreview" : "")
        }
      >
        <header className="topbar">
          <div className="row brandGroup">
            <Logo />
            <i />
            <button
              className="myDocs"
              aria-label={t("My resumes")}
              onClick={() => show("My resumes")}
            >
              <FolderOpen />
              <span>{t("My resumes")}</span>
            </button>
            <button
              className="myDocs careerButton"
              title={t("Career hub")}
              aria-label={t("Career hub")}
              onClick={() => show("Career hub")}
            >
              <BriefcaseBusiness />
              <span>{t("Career hub")}</span>
            </button>
          </div>
          <button
            className="docName"
            aria-label="Rename resume"
            onClick={() => show("Rename resume")}
          >
            <span>{cv.title || "Untitled resume"}</span>
            <PenLine />
          </button>
          <div className="row actions">
            <span
              className="saved"
              title={saved === "Saved" ? "Saved in this browser" : "Save failed"}
            >
              {saved === "Saved" ? <CloudCheck /> : <CloudOff />}
              {t(saved)}
            </span>
            <i />
            <IconButton
              label="Undo"
              disabled={!past.length}
              onClick={() => {
                replace(past.at(-1)!)
                setPast(past.slice(0, -1))
                setFuture([cv, ...future])
              }}
            >
              <Undo2 />
            </IconButton>
            <IconButton
              label="Redo"
              disabled={!future.length}
              onClick={() => {
                replace(future[0])
                setPast([...past, cv])
                setFuture(future.slice(1))
              }}
            >
              <Redo2 />
            </IconButton>
            <button
              aria-label={t("Download")}
              className="primary download"
              disabled={!!busy}
              onClick={() => show("Download resume")}
            >
              {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
              <span>{busy || t("Download")}</span>
              <ChevronDown />
            </button>
          </div>
        </header>
        <div className="bodyGrid">
          <aside className="editorPane">
            <nav>
              {tabs.map(([name, Icon]) => (
                <button
                  key={name}
                  aria-pressed={tab === name}
                  onClick={() => {
                    setTarget(undefined)
                    setTab(name)
                  }}
                >
                  <Icon />
                  {t(name)}
                </button>
              ))}
            </nav>
            <section className="editorScroll" ref={sidebar} key={cv.id}>
              {tab === "Content" && <Editor cv={cv} edit={edit} ai={assistant} />}
              {tab === "Design" && <Design cv={cv} edit={edit} />}
              {tab === "Templates" && (
                <>
                  <h2>{t("Choose a template")}</h2>
                  <Gallery cv={cv} select={(t) => edit(styleFor(t))} />
                </>
              )}
              {tab === "AI Tools" && (
                <Assistant cv={cv} edit={edit} target={target} account={() => show("Account")} />
              )}
            </section>
          </aside>
          <Preview
            cv={cv}
            edit={edit}
            full={full}
            templates={() => {
              expand(false)
              view(false)
              setTab("Templates")
            }}
            expand={() => expand(!full)}
          />
        </div>
        <button className="mobileSwitch primary" onClick={() => view(!mobile)}>
          {mobile ? (
            <>
              <PenLine />
              {t("Edit resume")}
            </>
          ) : (
            <>
              <Eye />
              {t("Preview")}
            </>
          )}
        </button>
        {popup && (
          <Modal title={t(popup)} close={() => show("")}>
            {popup === "Career hub" && <Career cv={cv} account={() => show("Account")} />}
            {popup === "Rename resume" && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const title = String(new FormData(e.currentTarget).get("title")).trim()
                  if (title) {
                    edit({ title })
                    show("")
                  }
                }}
              >
                <input
                  name="title"
                  aria-label="Resume name"
                  maxLength={130}
                  required
                  autoFocus
                  defaultValue={cv.title}
                />
                <button className="primary">Save name</button>
              </form>
            )}
            {popup === "Download resume" && (
              <div className="stack">
                <p>
                  {cv.title} · {cv.format === "Letter" ? "US Letter" : "A4"}
                </p>
                {[
                  ["PDF", "Download PDF", FileDown],
                  ["DOCX", "Editable Word document", FileText],
                  ["Print", "Print or save locally", Printer],
                  ["JSON", "Backup for re-import", Download],
                ].map(([type, label, Icon]) => (
                  <button
                    key={String(type)}
                    className={type === "PDF" ? "primary" : "secondary"}
                    onClick={() => exporting(String(type))}
                  >
                    <Icon />
                    {t(String(label))}
                  </button>
                ))}
                <p>
                  PDF
                  {process.env.NEXT_PUBLIC_BILLING_LIVE === "true" ||
                  process.env.NEXT_PUBLIC_BILLING_TEST === "true"
                    ? " and Word"
                    : ""}{" "}
                  download runs on the server without saving your data. Choose Print to keep
                  everything on your device. Word uses a simpler, editable layout.
                </p>
              </div>
            )}
            {popup === "My resumes" && (
              <div className="stack">
                <p>Saved in this browser. Export a backup before clearing site data.</p>
                <div className="row wrap">
                  <button className="primary" onClick={() => open(blank())}>
                    <Plus />
                    {t("New resume")}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => upload.current?.click()}
                    disabled={!!busy}
                  >
                    <Upload />
                    {busy || t("Import")}
                  </button>
                </div>
                <input
                  ref={upload}
                  type="file"
                  accept=".pdf,.docx,.json"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    e.target.value = ""
                    loading("Importing")
                    try {
                      open(await importFile(f))
                    } catch (err) {
                      warn((err as Error).message)
                    } finally {
                      loading("")
                    }
                  }}
                />
                <p>Import PDF or DOCX as editable text for review, or restore a JSON backup.</p>
                {docs.map((d) => (
                  <div className="row docRow" key={d.id}>
                    <button onClick={() => open(d)}>
                      <FileText />
                      {d.title}
                      {d.id === active && <Check />}
                    </button>
                    <IconButton
                      label="Duplicate"
                      onClick={() =>
                        open({
                          ...d,
                          id: crypto.randomUUID(),
                          title: (d.title + " copy").slice(0, 180),
                        })
                      }
                    >
                      <Copy />
                    </IconButton>
                    <IconButton label="Delete" onClick={() => remove(d)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                ))}
                <button
                  className="link"
                  onClick={() => open({ ...sample, id: crypto.randomUUID() })}
                >
                  {t("Create from sample")}
                </button>
                {history.length > 0 && (
                  <details>
                    <summary>Export history</summary>
                    {history.map((s, i) => (
                      <p key={i}>{s}</p>
                    ))}
                    <button className="link" onClick={() => save({ ...library, history: [] })}>
                      Clear history
                    </button>
                  </details>
                )}
                <div className="row between">
                  <button className="link" onClick={() => show("Account")}>
                    <UserCircle />
                    {t("Account")}
                  </button>
                  <button className="link" onClick={() => save({ ...library, dark: !dark })}>
                    {dark ? <Sun /> : <Moon />}
                    {dark ? "Light" : "Dark"} mode
                  </button>
                  <button className="link" onClick={() => show("Rename resume")}>
                    {t("Rename")}
                  </button>
                </div>
              </div>
            )}
            {popup === "Account" && <Account cv={cv} open={open} />}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </Modal>
        )}
        {error && !popup && (
          <button className="toast" role="alert" onClick={() => warn("")}>
            {error} ×
          </button>
        )}
      </div>
      <div className="printOnly">
        <Paper cv={cv} />
      </div>
    </>
  )
}
