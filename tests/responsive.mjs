import { mkdirSync } from "node:fs"
import { chromium } from "playwright"
import assert from "node:assert/strict"
mkdirSync("../scratch", { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
})
const page = await browser.newPage({ viewport: { width: 1360, height: 890 } })
const url = process.env.URL || "http://127.0.0.1:3000"
const log = []
page.on("pageerror", (e) => log.push(e.message))
try {
  await page.goto(url + "/home", { waitUntil: "networkidle" })
  console.log(
    "Gallery scale",
    await page
      .locator(".template .paper")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width),
  )
  await page.screenshot({ path: "../scratch/home.png" })
  await page.locator(".template").nth(1).click()
  await page.waitForURL(/\?template|\/$/)
  await page.waitForSelector(".templatePick")
  await page.waitForFunction(() =>
    document.querySelector(".templatePick").textContent.includes("Minimalist"),
  )
  await page.getByRole("button", { name: "Templates", exact: true }).click()
  await page.screenshot({ path: "../scratch/gallery.png" })
  await page.getByRole("button", { name: "Modern", exact: true }).first().click()
  await page.getByRole("button", { name: "Content", exact: true }).click()
  await page.getByRole("button", { name: "Toggle Professional summary", exact: true }).click()
  await page.locator(".sectionEdit textarea").fill("testing long resumes. ".repeat(350) + "ENDTAG")
  await page.waitForTimeout(500)
  console.log("pages", await page.locator(".sheet").count())
  assert((await page.locator(".sheet").count()) > 1)
  await page.locator(".sheet").last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: "../scratch/long.png" })
  await page.getByRole("button", { name: "Undo", exact: true }).click()
  await page.getByRole("button", { name: "Personal details", exact: true }).click()
  for (const width of [1600, 1400, 1175, 1060, 981, 960, 880, 810, 800, 645, 390, 320]) {
    await page.setViewportSize({ width, height: 840 })
    await page.waitForTimeout(150)
    const issues = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          "nav, .topbar, .previewTools, .editorScroll,.canvas,.personal,.block,.bodyGrid",
        ),
      )
        .filter((d) => d.scrollWidth > d.clientWidth + 2)
        .map((d) => [d.className, d.scrollWidth - d.clientWidth]),
    )
    if (issues.length) console.log(width, issues)
  }
  console.log(log)
} finally {
  await browser.close()
}
