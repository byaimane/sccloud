import { chromium } from "playwright"
import { mkdirSync } from "node:fs"
import assert from "node:assert/strict"
mkdirSync("../scratch", { recursive: true })
const url = process.env.URL || "http://127.0.0.1:3000"
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
})
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  const click = (name) => page.getByRole("button", { name, exact: true }).first().click()
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor({ state: "visible" })
  page.setDefaultTimeout(35000)
  for (const path of ["/api/admin/ai", "/api/assist", "/api/assist/options"]) {
    const res = await page.request.fetch(url + path, {
      method: path.endsWith("/options") ? "GET" : "POST",
    })
    assert.equal(res.status(), 401)
  }
  await page.goto(url + "/admin?demo=1#ai-providers", { waitUntil: "networkidle" })
  await see("Model access")
  await page.screenshot({ path: "../scratch/ai.png" })
  await click("Add provider")
  await page.locator("dialog").waitFor()
  await page.getByRole("combobox", { name: "Provider" }).selectOption("groq")
  assert(await page.getByLabel("API key").isDisabled())
  assert.equal(await page.getByLabel("Free", { exact: true }).isChecked(), false)
  await page.getByLabel("Model ID").fill("my-test-model")
  await page.getByLabel("Credits per successful draft").fill("4")
  await page.getByLabel("Lifetime", { exact: true }).uncheck()
  await page.screenshot({ path: "../scratch/ai-form.png" })
  await click("Add model")
  await see("my-test-model")
  await page.reload({ waitUntil: "networkidle" })
  await click("Edit my-test-model")
  assert.equal(await page.getByLabel("Credits per successful draft").inputValue(), "4")
  assert(await page.getByLabel("Pro", { exact: true }).isChecked())
  assert(!(await page.getByLabel("Lifetime", { exact: true }).isChecked()))
  await page.getByLabel("Enable this model").uncheck()
  await click("Save changes")
  await see("Disabled")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "../scratch/ai-mobile.png" })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await click("Edit my-test-model")
  await click("Remove")
  await click("Remove model")
  await page.getByText("my-test-model").waitFor({ state: "detached" })
  console.log("Provider configuration, disable, delete and mobile checks passed")
  const catalog = await (await page.request.get(url + "/api/catalog")).json()
  if (catalog.source === "supabase") {
    // Simulated membership in an isolated test browser. No credentials or network calls to a provider.
    const scope = await browser.newContext()
    const editor = await scope.newPage()
    await editor.route("**/*.supabase.co/**", (r) => r.abort())
    const id = crypto.randomUUID(),
      version = crypto.randomUUID()
    await editor.addInitScript(() => {
      localStorage.setItem(
        "resumecraft:auth",
        JSON.stringify({
          user: { id: "ui-test", email: "user@example.com" },
          access_token: "mock-access",
          refresh_token: "mock-refresh",
          expires_at: Date.now() / 1000 + 3600,
          token_type: "bearer",
        }),
      )
    })
    await editor.route("**/api/assist/options", (r) =>
      r.fulfill({
        json: {
          plan: "pro",
          credits: 4,
          models: [{ id, version, provider: "groq", model: "my-test-model", cost: 3 }],
        },
      }),
    )
    let body
    await editor.route("**/api/assist", async (r) => {
      body = r.request().postDataJSON()
      await r.fulfill({ json: { text: "Test draft for review.", credits: 1 } })
    })
    await editor.goto(url, { waitUntil: "networkidle" })
    await editor.getByText("AI Tools", { exact: true }).click()
    await editor.getByLabel("Writing model").selectOption(version)
    const button = editor.getByRole("button", { name: "Generate · 3 credits" })
    assert(await button.isDisabled())
    await editor.getByRole("checkbox", { name: /Groq/ }).check()
    await button.click()
    await editor.getByText("1 credit left", { exact: true }).waitFor()
    assert.equal(body.id, id)
    assert.equal(body.consent, true)
    assert(!("key" in body))
    assert(await button.isDisabled())
    assert(!(await editor.getByRole("checkbox", { name: /Groq/ }).isChecked()))
    await editor.getByText("Apply to Professional summary", { exact: true }).click()
    assert.match(await editor.locator(".canvas").innerText(), /Test draft for review/)
    console.log("Member model selection, consent, low balance and review passed")
    const back = {
      id: crypto.randomUUID(),
      version: crypto.randomUUID(),
      provider: "mistral",
      model: "alternative",
      cost: 2,
    }
    await editor.route("**/api/assist/options", (r) =>
      r.fulfill({
        json: {
          plan: "premium",
          credits: 70,
          fallback: true,
          models: [{ id, version, provider: "groq", model: "my-test-model", cost: 3 }, back],
        },
      }),
    )
    await editor.route("**/api/assist", (r) => {
      body = r.request().postDataJSON()
      const fields = JSON.parse(body.resume)
      fields[0] = body.task === "Tailor resume" ? "Targeted content" : "Designer de produit"
      return r.fulfill({ json: { text: JSON.stringify(fields), credits: 50 } })
    })
    await editor.getByRole("button", { name: "Refresh", exact: true }).click()
    await editor.getByText("70 credits left").waitFor()
    const tool = editor.locator(".assistant select").first()
    await tool.selectOption("Tailor resume")
    await editor.getByLabel("Automatic fallback").selectOption(back.version)
    await editor.locator(".assistant textarea").first().fill("Product designer and researcher")
    await editor.getByRole("checkbox", { name: /Mistral/ }).check()
    await button.click()
    await editor.getByText("Apply tailored resume").click()
    assert.match(await editor.locator(".canvas").innerText(), /Targeted content/)
    assert.equal(body.fallback.version, back.version)
    await tool.selectOption("Translate resume")
    await editor.getByRole("checkbox", { name: /Mistral/ }).check()
    await button.click()
    await editor.getByText("Apply translated resume").click()
    assert.match(await editor.locator(".canvas").innerText(), /Designer de produit/)
    assert.equal(body.language, "French")
    let shared
    await editor.route("**/api/studio", (r) => {
      const { op, a } = r.request().postDataJSON()
      if (op === "share") shared = a.payload
      return r.fulfill({ json: { plan: "premium", links: [], tickets: [] } })
    })
    await editor.getByRole("button", { name: "Career hub" }).click()
    await editor.getByRole("button", { name: "Share", exact: true }).click()
    const create = editor.getByRole("button", { name: "Create link" })
    await create.waitFor()
    assert(await create.isDisabled())
    await editor.getByLabel("I agree to publish this copy.").check()
    const sharing = editor.waitForResponse("**/api/studio")
    await create.click()
    await sharing
    assert.equal(shared.photo, "")
    assert.equal(shared.person.email, "")
    assert.equal(shared.person.phone, "")
    console.log(
      "Targeted CV, translation review, fallback choice and public snapshot redaction passed",
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
