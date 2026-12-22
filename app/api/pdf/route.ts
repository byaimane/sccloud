import { permitted } from "@/lib/member"
import { NextRequest } from "next/server"
import { prerender } from "react-dom/static"
import { createElement } from "react"
import { chromium } from "playwright-core"
import { readFileSync, existsSync } from "node:fs"
import { Paper } from "@/components/Paper"
import { schema } from "@/lib/resume"
import { limited, readJSON } from "@/lib/server"
export const maxDuration = 45
const asset = (path: string) => readFileSync(process.cwd() + path).toString("base64")
function font(name: string, path: string, weight: string) {
  return (
    '@font-face{font-family:"' +
    name +
    '";font-weight:' +
    weight +
    ";src:url(data:font/woff2;base64," +
    asset("/node_modules/@fontsource" + path + "-normal.woff2") +
    ') format("woff2")}'
  )
}
async function launch() {
  const local = process.env.CHROMIUM_PATH || "/usr/bin/chromium"
  if (existsSync(local)) return chromium.launch({ executablePath: local, headless: true })
  const chrome = (await import("@sparticuz/chromium")).default
  return chromium.launch({
    args: chrome.args,
    executablePath: await chrome.executablePath(),
    headless: true,
  })
}
let active = 0
export async function POST(req: NextRequest) {
  if (limited(req, "pdf") || active >= 2)
    return new Response("Please try again in a minute.", { status: 429 })
  const result = schema.safeParse(await readJSON(req))
  if (!result.success) return new Response("Check resume length and fields.", { status: 400 })
  const cv = result.data
  if (!(await permitted(req, cv.template))) return new Response("Premium template", { status: 403 })
  active++
  let browser
  try {
    if (cv.photo === "/sample.png")
      cv.photo = "data:image/png;base64," + asset("/public/sample.png")
    const { prelude } = await prerender(createElement(Paper, { cv }))
    const html = await new Response(prelude).text()
    const css =
      readFileSync(process.cwd() + "/app/paper.css", "utf8") +
      font("Inter Variable", "-variable/inter/files/inter-latin-wght", "100 900") +
      font("Manrope Variable", "-variable/manrope/files/manrope-latin-wght", "200 800") +
      font("Lora", "/lora/files/lora-latin-400", "400") +
      font("Lora", "/lora/files/lora-latin-700", "700") +
      "@page{size:" +
      cv.format +
      ";margin:" +
      cv.margin +
      "px}"
    browser = await launch()
    const page = await browser.newPage({ javaScriptEnabled: false, offline: true })
    await page.emulateMedia({ media: "print" })
    await page.setContent(
      "<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:\"><style>" +
        css +
        "</style>" +
        html,
    )
    await page.evaluate(() => document.fonts.ready)
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true })
    return new Response(new Uint8Array(pdf), {
      headers: { "content-type": "application/pdf", "cache-control": "no-store" },
    })
  } catch (e) {
    console.error("PDF rendering failed", e instanceof Error ? e.name : "")
    return new Response("PDF unavailable. Use Print to save as PDF.", { status: 503 })
  } finally {
    active--
    await browser?.close()
  }
}
