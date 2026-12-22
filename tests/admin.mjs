import { chromium } from "playwright"
import assert from "node:assert/strict"
import { mkdirSync } from "node:fs"
mkdirSync("../scratch", { recursive: true })
const url = process.env.URL || "http://127.0.0.1:3000"
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 990 } })
  page.setDefaultTimeout(16000)
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 240))
  })
  const click = (name) => page.getByRole("button", { name, exact: true }).first().click()
  const fill = (label, text) => page.getByLabel(label, { exact: true }).fill(text)
  const check = async (name) => {
    await page.getByText(name, { exact: true }).first().waitFor({ state: "visible" })
  }
  const resp = await page.request.get(url + "/api/catalog", { timeout: 50000 })
  console.log("Catalog", resp.status(), (await resp.text()).slice(-64))
  assert.equal(resp.status(), 200)
  for (const ep of ["/api/admin", "/api/account", "/api/checkout", "/api/paypal/capture"]) {
    const r = await page.request.post(url + ep, { data: { kind: "read" } })
    assert([401, 503].includes(r.status()))
  }
  await page.goto(url + "/admin", { waitUntil: "networkidle", timeout: 60000 })
  await page.locator("h1").first().waitFor({ state: "visible" })
  console.log((await page.locator("body").innerText()).slice(0, 160))
  if (await page.getByText("Admin sign in", { exact: true }).count()) {
    await page.screenshot({ path: "../scratch/sign.png" })
    await page.getByText("Explore sample dashboard").click()
  }
  await check("Recent transactions")
  await page.waitForTimeout(500)
  await page.screenshot({ path: "../scratch/overview.png" })
  await click("Payment methods")
  await click("Add method")
  await page.getByLabel("Payment provider").selectOption("paypal")
  await fill("Checkout label", "PayPal sandbox")
  await page.locator("dialog").getByRole("button", { name: "Add method" }).click()
  await check("PayPal sandbox")
  await page.reload({ waitUntil: "networkidle" })
  await check("PayPal sandbox")
  await page.screenshot({ path: "../scratch/gateways.png" })
  await click("Plans")
  await click("Edit Pro")
  await fill("Monthly price in USD", "7.49")
  await click("Save changes")
  await check("$7.49 / month")
  await click("Users")
  await fill("Search", "maya.chen@")
  await click("Edit Maya Chen")
  await fill("Remaining AI credits", "37")
  await click("Save changes")
  await check("37")
  await click("Transactions")
  await page.getByLabel("Filter").selectOption("Pending")
  await page.locator("tbody tr").first().click()
  await click("Approve transfer")
  await check("No transactions to show.")
  await click("Activity log")
  await check("Updated plan · Pro")
  await click("Overview")
  await page.getByLabel("Report range").selectOption("7")
  const file = page.waitForEvent("download")
  await click("Export CSV")
  assert((await file).suggestedFilename().endsWith(".csv"))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "../scratch/adminphone.png" })
  await click("Open navigation")
  await click("Users")
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log(
    "Admin access boundary, methods, pricing, member changes, approvals, audit, CSV and mobile tests passed",
  )
} finally {
  await browser.close()
}
