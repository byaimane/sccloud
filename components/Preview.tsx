import { useEffect, useRef, useState } from "react"
import { Minus, Plus, Maximize, Minimize, ChevronDown, PanelsTopLeft } from "lucide-react"
import { CV } from "@/lib/resume"
import { Paper, dimensions } from "./Paper"
import { IconButton, Colors } from "./Controls"
export function Preview({
  cv,
  edit,
  templates,
  full,
  expand,
}: {
  cv: CV
  edit: (patch: Partial<CV>) => void
  templates: () => void
  full: boolean
  expand: () => void
}) {
  const [width, setWidth] = useState(0)
  const [zoom, scale] = useState<number | null>(null)
  const [count, pages] = useState(1)
  const canvas = useRef<HTMLDivElement>(null),
    first = useRef<HTMLDivElement>(null)
  const [w, h] = dimensions(cv)
  const fit = width
    ? Math.min(100, Math.floor(((width - (width < 550 ? 28 : width < 710 ? 58 : 90)) / w) * 100))
    : 80
  const value = zoom ?? fit
  useEffect(() => {
    const ob = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ob.observe(canvas.current!)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    const flow = first.current!.querySelector(".paperFlow")!
    let mounted = true
    const measure = () =>
      mounted && pages(Math.max(1, Math.round((flow.scrollWidth + cv.margin * 2) / w)))
    measure()
    document.fonts.ready.then(measure)
    return () => {
      mounted = false
    }
  }, [cv, w])
  return (
    <main className="previewPane">
      <div className="previewTools">
        <div className="row">
          <button className="templatePick" onClick={templates}>
            <PanelsTopLeft />
            {cv.template}
            <ChevronDown />
          </button>
          <Colors color={cv.color} set={(color) => edit({ color })} />
        </div>
        <div className="row zoomControls">
          <div className="zoom">
            <IconButton
              label="Zoom out"
              disabled={value <= 25}
              onClick={() => scale(Math.max(25, value - 10))}
            >
              <Minus />
            </IconButton>
            <button title="Fit to width" onClick={() => scale(null)}>
              {value}%
            </button>
            <IconButton
              label="Zoom in"
              disabled={value >= 160}
              onClick={() => scale(Math.min(160, value + 10))}
            >
              <Plus />
            </IconButton>
          </div>
          <IconButton
            label={full ? "Exit full screen" : "Full screen"}
            className="expand"
            onClick={expand}
          >
            {full ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
      </div>
      <div ref={canvas} className="canvas">
        <div className="sheets" style={{ width: (w * value) / 100 }}>
          {Array.from({ length: count }, (_, i) => (
            <div
              key={i}
              className="sheet"
              style={{ width: (w * value) / 100, height: (h * value) / 100 }}
              ref={i === 0 ? first : null}
            >
              <div
                style={{
                  transform: "scale(" + value / 100 + ")",
                  transformOrigin: "0 0",
                  width: w,
                  height: h,
                  background: "white",
                }}
              >
                <div className="pageClip" style={{ clipPath: "inset(0 " + cv.margin + "px)" }}>
                  <div style={{ transform: "translateX(-" + w * i + "px)" }}>
                    <Paper cv={cv} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
