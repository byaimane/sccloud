import { useLocale } from "./Locale"
import { X, Check, Palette } from "lucide-react"
import { useEffect, useRef } from "react"
import { colors, CV, templates, styleFor } from "@/lib/resume"
import { Paper, dimensions } from "./Paper"
export function Logo() {
  const { brand } = useLocale()
  return (
    <a className="brand" href="/home" title="ResumeCraft AI home">
      <img src={brand.logo || "/logo.svg"} alt="" />
      {brand.brand}
      <span>AI</span>
    </a>
  )
}
export function IconButton({
  label,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={"iconBtn " + (props.className || "")}
    >
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    return () => dlg.close()
  }, [])
  return (
    <dialog
      className="dialogShade"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="row between">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Colors({
  color,
  set,
  custom = false,
}: {
  color: string
  set: (v: string) => void
  custom?: boolean
}) {
  return (
    <div className="swatches">
      {colors.map((v, i) => (
        <button
          key={v}
          style={{ background: v, color: v }}
          aria-label={["Blue", "Navy", "Teal", "Violet", "Rose"][i]}
          aria-pressed={v === color}
          onClick={() => set(v)}
        >
          {v === color && <Check />}
        </button>
      ))}
      {custom && (
        <label className="customColor">
          <Palette />
          <input
            type="color"
            aria-label="Custom color"
            value={color}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
    </div>
  )
}
export function Gallery({ cv, select }: { cv: CV; select: (t: CV["template"]) => void }) {
  const [w, h] = dimensions(cv)
  return (
    <div className="gallery">
      {templates.map((t) => (
        <button
          aria-label={t}
          className="template"
          key={t}
          aria-pressed={cv.template === t}
          onClick={() => select(t)}
        >
          <div style={{ aspectRatio: w + "/" + h }}>
            <div style={{ transform: "scale(calc(100cqw / " + w + "px))" }} aria-hidden>
              <Paper cv={{ ...cv, ...styleFor(t) }} />
            </div>
          </div>
          <span>
            {t}
            {!["Modern", "Minimalist", "ATS"].includes(t) && (
              <small className="tierNote">Pro</small>
            )}
            {cv.template === t && <Check />}
          </span>
        </button>
      ))}
    </div>
  )
}
