import { chromium } from "playwright"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
const dir = mkdtempSync(tmpdir() + "/resume-")
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
})
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("response", async (res) => {
    if (res.status() >= 400)
      console.log("Error", res.status(), res.url(), (await res.text()).slice(0, 200))
  })
  const go = (name) =>
    page.getByRole("button", { name, exact: true }).first().click({ timeout: 4500 })
  const url = process.env.URL || "http://127.0.0.1:3000"
  await page.goto(url, { waitUntil: "networkidle" })
  await page.getByLabel("First name").fill("Avery")
  const name = page.locator(".canvas h1").first()
  assert.equal(await name.innerText(), "Avery Bennett")
  await go("Undo")
  assert.equal(await name.innerText(), "Olivia Bennett")
  await go("Redo")
  assert.equal(await name.innerText(), "Avery Bennett")
  await page.reload({ waitUntil: "networkidle" })
  await page.waitForFunction(
    () => document.querySelector(".canvas h1")?.textContent === "Avery Bennett",
    {},
    { timeout: 4500 },
  )
  assert.equal(await name.innerText(), "Avery Bennett")
  console.log("Editing, autosave, undo, redo passed")
  const save = async (label, ext) => {
    await go("Download")
    const download = page.waitForEvent("download", { timeout: 45000 })
    await go(label)
    const file = dir + "/cv." + ext
    await (await download).saveAs(file)
    return file
  }
  const pdf = await save("Download PDF", "pdf")
  const text = execFileSync("pdftotext", [pdf, "-"]).toString()
  console.log(pdf, text.slice(0, 200))
  assert.match(text, /Avery Bennett/)
  assert.match(text, /Usability testing/)
  assert.match(execFileSync("pdfinfo", [pdf]).toString(), /Pages:\s+1\n/)
  const doc = await save("Editable Word document", "docx")
  assert.match(execFileSync("unzip", ["-p", doc, "word/document.xml"]).toString(), /Avery Bennett/)
  console.log("PDF and Word passed")
  await go("Templates")
  assert.equal(await page.locator(".template").count(), 12)
  await go("Academic")
  await go("Design")
  await page.getByLabel("Paper size").selectOption("Letter")
  await go("Content")
  await go("Remove")
  await go("My resumes")
  await go("New resume")
  assert.equal(await name.innerText(), "Your name")
  for (const file of [doc, pdf]) {
    await go("My resumes")
    await page.locator("dialog input[type=file]").setInputFiles(file)
    await page.locator("dialog").waitFor({ state: "detached", timeout: 18000 })
    assert.match(await page.locator(".canvas").innerText(), /Figma/)
  }
  console.log("Import and templates passed")
  await page.setViewportSize({ width: 390, height: 820 })
  await go("Preview")
  assert(await name.isVisible())
  await go("Edit resume")
  await go("AI Tools")
  await go("Create local draft")
  await go("Apply to Professional summary")
  await go("Preview")
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  console.log("Mobile and local assistant passed")
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
