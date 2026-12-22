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
  const mock = {
    provider: "openai",
    model: "sample-1",
    plans: ["pro"],
    cost: 2,
    enabled: true,
    key: "mock-secret-one",
  }
  await db.exec("set role anon")
  await assert.rejects(ai("admin"))
  await login(client)
  assert.equal((await ai("options")).credits, 3)
  await assert.rejects(ai("save", mock))
  await assert.rejects(job("reserve", crypto.randomUUID()))
  await login(owner)
  const added = await ai("save", mock)
  assert(!JSON.stringify(added).includes("secret"))
  const [model] = added.models
  await assert.rejects(ai("save", { ...model, provider: "gemini" }))
  await login(client)
  assert.deepEqual((await ai("options")).models, [])
  await service()
  assert.equal((await job("reserve", model.id, model.version)).error, "unavailable")
  await login(owner)
  const user = { id: client, plan: "pro", credits: 3, name: "Client", suspended: false }
  const update = async (item) =>
    query("request('change',$1)", JSON.stringify({ kind: "user", item }))
  await update(user)
  await login(client)
  const allowed = await ai("options")
  assert.equal(allowed.models.length, 1)
  assert(!JSON.stringify(allowed).includes("secret"))
  await service()
  const reservation = await job("reserve", model.id, model.version)
  assert.equal(reservation.key, mock.key)
  assert.equal((await job("reserve", model.id, model.version)).error, "credits")
  assert.equal((await job("refund", reservation.ticket)).credits, 3)
  assert.equal((await job("refund", reservation.ticket)).credits, 3)
  await login(owner)
  const [edited] = (await ai("save", { ...model, model: "sample-2", key: "mock-secret-two" }))
    .models
  await assert.rejects(ai("remove", model))
  await service()
  assert.equal((await job("reserve", model.id, model.version)).error, "unavailable")
  const second = await job("reserve", edited.id, edited.version)
  assert.equal(second.key, "mock-secret-two")
  assert.equal((await job("complete", second.ticket)).credits, 1)
  assert.equal((await job("refund", second.ticket)).credits, 1)
  await login(owner)
  await update({ ...user, suspended: true })
  await service()
  assert.equal((await job("reserve", edited.id, edited.version)).error, "forbidden")
  await login(owner)
  await update(user)
  const [disabled] = (await ai("save", { ...edited, enabled: false })).models
  await service()
  assert.equal((await job("reserve", disabled.id, disabled.version)).error, "unavailable")
  await login(owner)
  assert.equal((await ai("remove", disabled)).models.length, 0)
  await db.exec("reset role")
  assert.equal((await db.query("select * from vault.secrets")).rows.length, 0)
  console.log("AI plan, secret isolation, key rotation, suspension, credit and refund tests passed")
} finally {
  await db.close()
}
