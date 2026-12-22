import { PGlite } from "@electric-sql/pglite"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
const db = new PGlite()
const owner = crypto.randomUUID(),
  client = crypto.randomUUID()
try {
  await db.exec(`create schema auth; create schema vault;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),banned_until timestamptz,deleted_at timestamptz);
create role authenticated;create role anon;create role service_role bypassrls;
create function auth.uid() returns uuid language sql as $$ select current_setting('mock.uid')::uuid $$;
insert into auth.users(id,email) values ('${owner}','owner@example.com'),('${client}','client@example.com');
-- Stand-in for the Vault extension. This test database contains fake keys only.
create table vault.secrets(id uuid default gen_random_uuid(), name text,secret text);
create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
create function vault.create_secret(k text,n text) returns uuid language sql as $$ insert into vault.secrets(name,secret) values(n,k) returning id $$;
create function vault.update_secret(i uuid,k text) returns void language sql as $$ update vault.secrets set secret=k where id=i $$;`)
  for (const file of [
    "202612210001_resumecraft",
    "202612210002_ai_providers",
    "20261222165308_career_suite",
  ])
    await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"))
  await db.exec("insert into resumecraft.owners(email) values ('owner@example.com')")
  const login = (id) => db.exec("set role authenticated; set mock.uid='" + id + "'")
  const query = async (sql, ...args) =>
    (await db.query("select public.resumecraft_" + sql + " as result", args)).rows[0].result
  const ai = (op, item = {}) => query("ai_options($1,$2)", op, JSON.stringify(item))
  const job = (op, ref, revision = null) => query("ai_job($1,$2,$3,$4)", op, client, ref, revision)
  const service = () => db.exec("set role service_role")
  const studio = (op, a = {}) => query("studio($1,$2)", op, JSON.stringify(a))
  const read = (op, id = null) => query("published($1,$2)", op, id)
  await db.exec("set role anon")
  await assert.rejects(studio("member"))
  await assert.rejects(query("mail($1)", crypto.randomUUID()))
  assert.equal((await query("catalog()")).plans.length, 4)
  await login(owner)
  const settings = (await studio("admin")).settings
  const code = (await studio("member")).invitation
  await studio("settings", { ...settings, trial_days: 7 })
  const post = {
    title: "How to write",
    body: "Example",
    description: "Read this",
    kind: "post",
    published: false,
  }
  const [doc] = (await studio("content", post)).content
  assert.equal(await read("post", doc.id), null)
  await studio("content", { ...doc, published: true })
  await studio("coupon", { code: "SAVE10", percent: 10, enabled: true, expires: "2099-01-01" })
  await login(client)
  assert.equal((await read("post", doc.id)).body, "Example")
  assert.equal(await studio("discount", { code: "save10" }), 10)
  await assert.rejects(studio("admin"))
  await assert.rejects(studio("reply", {}))
  await assert.rejects(studio("settings", settings))
  await studio("claim", { code })
  await assert.rejects(studio("claim", { code }))
  const share = { payload: { title: "Public copy" }, kind: "portfolio", consent: true }
  await assert.rejects(studio("share", share))
  assert.equal((await studio("trial")).plan, "premium")
  await assert.rejects(studio("trial"))
  const [link] = (await studio("share", share)).links
  assert.equal((await read("share", link.id)).payload.title, "Public copy")
  const [ticket] = (await studio("ticket", { subject: "Help", body: "Test" })).tickets
  await studio("newsletter", { enabled: true })
  await login(owner)
  const [campaign] = (await studio("content", { ...post, kind: "campaign" })).content
  await studio("revoke", link)
  assert(await read("share", link.id))
  assert.equal((await studio("member")).tickets.length, 0)
  await studio("reply", { id: ticket.id, answer: "Sent", closed: true })
  await service()
  assert.equal((await query("mail($1)", campaign.id)).audience.length, 1)
  await query("mail($1,$2)", campaign.id, client)
  assert.equal((await query("mail($1)", campaign.id)).audience.length, 0)
  const settle = (arg) =>
    query("service('settle',$1)", JSON.stringify({ provider: "stripe", uid: client, ...arg }))
  const charge = {
    plan: "premium",
    amount: 19990,
    ref: "year",
    cadence: "year",
    sub: "paid-1",
    expires: Math.floor(Date.now() / 1000) + 365 * 86400,
  }
  assert(await settle(charge))
  assert(!(await settle(charge)))
  await settle({ plan: "credits", amount: 500, ref: "extra" })
  await login(client)
  assert.equal((await query("request('profile')")).credits, 3700)
  assert.equal((await studio("member")).tickets[0].answer, "Sent")
  await studio("revoke", link)
  assert.equal(await read("share", link.id), null)
  await service()
  await query("service('cancel',$1)", JSON.stringify({ sub: "paid-1" }))
  await login(client)
  assert.equal((await query("request('profile')")).credits, 100)
  await assert.rejects(studio("trial"))
  await login(owner)
  const report = await studio("admin")
  assert.equal(report.rewards.length, 1)
  assert.equal(report.rewards[0].cents, 1999)
  assert.equal((await query("request('profile')")).credits, 13)
  console.log(
    "Studio permissions, tiers, trials, coupons, editorial, consent, support, share revocation, referral and payment checks passed",
  )
} finally {
  await db.close()
}
