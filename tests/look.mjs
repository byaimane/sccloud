import { mkdirSync } from "node:fs"
import { chromium } from "playwright"
mkdirSync("../scratch", { recursive: true })
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
})
const page = await browser.newPage()
page.on("pageerror", (e) => console.log(e.message.slice(0, 400)))
page.on("console", (e) => {
  if (e.type() === "error") console.log(e.text().slice(0, 500))
})
await page.goto(process.env.URL || "http://127.0.0.1:3000", { waitUntil: "networkidle" })
for (const [width, height] of [
  [1440, 945],
  [1280, 800],
  [390, 844],
]) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(400)
  await page.screenshot({ path: "../scratch/" + width + ".png" })
}
console.log((await page.locator("body").innerText()).slice(0, 400))
await browser.close()
