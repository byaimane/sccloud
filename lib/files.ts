import { CV, blank, schema, section } from "./resume"
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export async function exportFile(cv: CV, type: string) {
  if (type === "JSON") return new Blob([JSON.stringify(cv)], { type: "application/json" })
  const test =
    process.env.NEXT_PUBLIC_BILLING_LIVE === "true" ||
    process.env.NEXT_PUBLIC_BILLING_TEST === "true"
  if (type === "DOCX" && !test) return (await import("./word")).word(cv)
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (test) {
    const { client } = await import("./cloud")
    const token = (await client()?.auth.getSession())?.data.session?.access_token
    if (token) headers.authorization = "Bearer " + token
  }
  const res = await fetch(type === "DOCX" ? "/api/docx" : "/api/pdf", {
    method: "POST",
    headers,
    body: JSON.stringify(cv),
  })
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "Premium download. See My resumes → Account."
        : (await res.text()).slice(0, 120) || "Could not export. Try Print.",
    )
  return res.blob()
}
export async function importFile(f: File) {
  if (f.size > 5 * 1024 * 1024) throw Error("Select a file smaller than 5 MB.")
  const ext = f.name.toLowerCase().split(".").pop()
  if (ext === "json")
    return { ...schema.parse(JSON.parse(await f.text())), id: crypto.randomUUID() }
  const data = await f.arrayBuffer()
  let text = ""
  if (ext === "docx") {
    const mammoth = await import("mammoth")
    text = (await mammoth.extractRawText({ arrayBuffer: data })).value
  } else if (ext === "pdf") {
    const pdf = await import("pdfjs-dist")
    pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
    const task = pdf.getDocument({ data })
    const doc = await task.promise
    try {
      if (doc.numPages > 20) throw Error("Please import a PDF of 20 pages or fewer.")
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const content = await page.getTextContent()
        text +=
          content.items
            .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
            .join("") + "\n"
      }
    } finally {
      await task.destroy()
    }
  } else throw Error("Choose a PDF, DOCX or JSON file.")
  if (!text.trim()) throw Error("No readable text. Try a document with selectable text.")
  if (text.length > 15000) throw Error("This document exceeds 15,000 characters.")
  const cv = blank()
  cv.title = f.name.replace(/\.[^.]+$/, "").slice(0, 180)
  const lines = text
    .trim()
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const first = lines[0]
  if (first.length < 50 && !first.includes("@")) {
    const [name, ...rest] = lines.shift()!.split(/\s+/)
    cv.person.first = name
    cv.person.last = rest.join(" ")
  }
  cv.sections.unshift({ ...section("custom"), title: "Imported text", text: lines.join("\n") })
  return cv
}
