import type { CV } from "./resume"
export async function word(cv: CV) {
  const { Document, Packer, Paragraph, TextRun } = await import("docx")
  const p = cv.person
  const row = (text: string, size = cv.size * 1.5, bold = false, color = "243043", before = 50) =>
    new Paragraph({
      spacing: { before, after: 60 },
      keepNext: bold,
      children: [
        new TextRun({
          text,
          bold,
          color,
          size: Math.round(size),
          font: cv.font.replace(" Variable", ""),
        }),
      ],
    })
  const accent = cv.color.slice(1)
  const body = [
    row([p.first, p.last].join(" "), 46, true),
    row(p.role, 32, true, accent),
    row([p.email, p.phone, p.city, p.website, p.linkedin, p.extra].filter(Boolean).join(" | "), 20),
  ]
  for (const s of cv.sections) {
    const entries = s.items.filter((i) => Object.values(i).some((v) => v.trim()))
    if (!s.text.trim() && !entries.length) continue
    body.push(row(s.title.toUpperCase(), 25, true, accent, 240))
    if (s.text) body.push(...s.text.split("\n").map((v) => row(v)))
    for (const i of entries) {
      body.push(
        row(
          [i.title, i.org, i.city, i.date].filter(Boolean).join("  |  "),
          23,
          true,
          "162139",
          130,
        ),
      )
      if (i.body)
        body.push(
          ...i.body
            .split("\n")
            .filter(Boolean)
            .map(
              (text) =>
                new Paragraph({
                  bullet: { level: 0 },
                  children: [new TextRun({ text, size: Math.round(cv.size * 1.5) })],
                }),
            ),
        )
    }
  }
  const m = cv.margin * 15
  return Packer.toBlob(
    new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: m, bottom: m, left: m, right: m },
              size:
                cv.format === "Letter"
                  ? { width: 12240, height: 15840 }
                  : { width: 11906, height: 16838 },
            },
          },
          children: body,
        },
      ],
    }),
  )
}
