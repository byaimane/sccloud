import { PGlite } from "@electric-sql/pglite"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
const db = new PGlite()
try {
  const a = "11111111-0000-0000-0000-000000000000",
    b = "22222222-0000-0000-0000-000000000000"
  await db.exec(`create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
create role authenticated;create role anon;create role service_role bypassrls;
create function auth.uid() returns uuid language sql as $$ select current_setting('mock.uid')::uuid $$;
insert into auth.users(id,email,email_confirmed_at) values ('${a}','owner@example.com',null),('${b}','client@example.com',now());`)
  await db.exec(readFileSync("supabase/migrations/202612210001_resumecraft.sql", "utf8"))
  await db.exec("insert into resumecraft.owners(email) values ('owner@example.com')")
  const login = async (id) => db.exec("set role authenticated; set mock.uid='" + id + "'")
  const call = async (op, arg = {}, api = "request") =>
    (
      await db.query("select public.resumecraft_" + api + "($1,$2) as result", [
        op,
        JSON.stringify(arg),
      ])
    ).rows[0].result
  const change = (kind, item) => call("change", { kind, item })
  const catalog = async () =>
    (await db.query("select public.resumecraft_catalog() as result")).rows[0].result
  await db.exec("set role anon")
  assert.equal((await catalog()).plans.length, 3)
  await assert.rejects(call("admin"))
  await login(a)
  await assert.rejects(call("admin"))
  await db.exec("reset role;update auth.users set email_confirmed_at=now()")
  await login(b)
  await assert.rejects(call("admin"))
  await assert.rejects(call("change", { kind: "user", item: { id: b, credits: 10 } }))
  await assert.rejects(call("refund", { uid: b }, "service"))
  await assert.rejects(db.query("select * from resumecraft.members"))
  const save = (id) => call("save", { cv: { id, template: "Modern" } })
  await save("1")
  await assert.rejects(save("2"))
  await login(a)
  const d = await call("admin")
  assert.equal(d.users.length, 2)
  assert.equal((await call("status")).docs.length, 0)
  await change("plan", { ...d.plans[0], limit: 2 })
  await change("plan", { ...d.plans[2], price: 3999 })
  assert.equal((await catalog()).plans[2].price, 3999)
  await change("method", { id: "bank", enabled: true, instructions: "Sample", label: "Bank" })
  await change("method", { id: "paypal", enabled: true, instructions: "", label: "PayPal" })
  const u = d.users.find((u) => u.id === b)
  await change("user", { ...u, suspended: true })
  await login(b)
  await assert.rejects(call("status"))
  await login(a)
  await change("user", { ...u, credits: 4 })
  await login(b)
  assert.equal((await save("2")).docs.length, 2)
  const ref = (await call("bank")).pending
  assert(ref)
  await login(a)
  await change("transfer", { id: ref, approved: true })
  await assert.rejects(change("transfer", { id: ref, approved: true }))
  await login(b)
  assert.equal((await call("status")).credits, 104)
  await db.exec("set role service_role")
  const payment = { uid: a, ref: "123", plan: "lifetime", provider: "paypal", amount: 3999 }
  assert.equal(await call("settle", payment, "service"), true)
  assert.equal(await call("settle", payment, "service"), false)
  await login(a)
  assert.equal((await call("status")).credits, 103)
  console.log(
    "Verified auth, permissions, user isolation, subscriptions, transfers, plan limits and idempotent payments",
  )
} finally {
  await db.close()
}
