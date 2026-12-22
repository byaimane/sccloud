import assert from "node:assert/strict"
import { handle } from "../supabase/functions/resumecraft-ai/handler.mjs"
const id = crypto.randomUUID(),
  uid = crypto.randomUUID(),
  version = crypto.randomUUID()
const input = {
  id,
  version,
  consent: true,
  task: "Professional summary",
  resume: "Designer",
  original: "",
  job: "",
}
const env = (k) =>
  ({
    SUPABASE_URL: "https://db.example.com",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "server",
  })[k]
const content = { text: "Good draft", type: "text" }
for (const provider of ["openai", "anthropic", "gemini", "mistral", "groq", "deepseek"]) {
  const calls = []
  let failed = false,
    blocked = false,
    invalid = false
  const send = async (url, init) => {
    if (url.endsWith("/auth/v1/user"))
      return Response.json({ id: uid }, { status: invalid ? 401 : 200 })
    const body = JSON.parse(init.body)
    if (url.endsWith("resumecraft_ai_job")) {
      assert.equal(body.uid, uid)
      calls.push(body.op)
      if (body.op === "reserve")
        return Response.json(
          blocked
            ? { error: "credits" }
            : { ticket: "ticket", provider, key: "fake-key-only", model: "test-model" },
        )
      return Response.json({ state: body.op === "complete" ? "completed" : "refunded", credits: 2 })
    }
    assert(!url.includes("fake-key-only"))
    assert(!init.body.includes("server"))
    assert(!init.body.includes("fake-key-only"))
    assert.equal(init.redirect, "error")
    if (failed) return Response.json({ error: "fake-key-only" }, { status: 401 })
    return Response.json({
      output: [{ content: [{ ...content, type: "output_text" }] }],
      candidates: [{ content: { parts: [content] } }],
      choices: [{ message: { content: content.text } }],
      content: [content],
    })
  }
  const run = async (data = input) =>
    handle(
      new Request("https://test.invalid", {
        method: "POST",
        body: JSON.stringify({ ...data, uid: "impersonation" }),
        headers: { Authorization: "Bearer fake" },
      }),
      env,
      send,
    )
  invalid = true
  assert.equal((await run()).status, 401)
  invalid = false
  assert.equal((await run({ ...input, consent: false })).status, 400)
  assert.deepEqual(calls, [])
  assert.deepEqual(await (await run()).json(), { text: "Good draft", credits: 2 })
  failed = true
  const res = await run()
  assert.equal(res.status, 502)
  assert(!(await res.text()).includes("fake-key-only"))
  blocked = true
  assert.equal((await run()).status, 403)
  assert.deepEqual(calls, ["reserve", "complete", "reserve", "refund", "reserve"])
}
console.log(
  "Six mocked provider integrations, identity verification, consent, refunds and error redaction passed",
)
const fallback = { id: crypto.randomUUID(), version: crypto.randomUUID() }
const attempt = async (
  task,
  plan,
  { error = false, language, resume = "UX", job = "Design", fallbackAllowed = true } = {},
) => {
  const calls = []
  const send = async (url, init) => {
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: uid })
    const body = JSON.parse(init.body)
    if (url.endsWith("resumecraft_ai_job")) {
      calls.push(body.op)
      return Response.json(
        body.op === "reserve"
          ? {
              ticket: "example",
              key: "key-only-for-testing",
              model: "demo",
              provider: body.ref === fallback.id ? "mistral" : "groq",
              plan,
              fallback: fallbackAllowed,
            }
          : { state: body.op === "complete" ? "completed" : "refunded", credits: 5 },
      )
    }
    if (error && url.includes("groq.com")) return Response.json({}, { status: 500 })
    return Response.json({
      choices: [{ message: { content: language ? '["Traduction"]' : "An approved result" } }],
    })
  }
  const result = await handle(
    new Request("https://example.org", {
      method: "POST",
      headers: { authorization: "Bearer mock" },
      body: JSON.stringify({ ...input, task, language, resume, job, fallback }),
    }),
    env,
    send,
  )
  return { status: result.status, data: await result.json(), calls }
}
const retry = await attempt("LinkedIn profile", "pro", { error: true })
assert.equal(retry.data.backup, true)
assert.deepEqual(retry.calls, ["reserve", "refund", "reserve", "complete"])
assert.equal(
  (await attempt("LinkedIn profile", "pro", { error: true, fallbackAllowed: false })).status,
  502,
)
assert.equal((await attempt("Cover letter", "free")).status, 403)
assert.equal((await attempt("Interview practice", "pro")).status, 403)
assert.equal((await attempt("Interview practice", "premium")).status, 200)
assert.equal((await attempt("Tailor resume", "premium", { job: "" })).status, 400)
assert.equal(
  (await attempt("Translate resume", "premium", { language: "French", resume: '["Hello"]' }))
    .status,
  200,
)
assert.equal(
  (
    await attempt("Translate resume", "premium", {
      language: "French",
      resume: '["Hello","Different"]',
    })
  ).status,
  502,
)
console.log("Paid task rules, fallback refunds and translation validation passed")
