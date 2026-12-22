import { PGlite } from "@electric-sql/pglite"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
const db = new PGlite()
const a = "11111111-0000-0000-0000-000000000000",
  b = "22222222-0000-0000-0000-000000000000"
await db.exec(`create schema auth;create table auth.users(id uuid primary key);
create role authenticated; create role anon; create role service_role bypassrls;
create function auth.uid() returns uuid language sql as $$ select '${a}'::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${a}'),('${b}');`)
await db.exec(readFileSync("supabase/legacy/001_resumes.sql", "utf8"))
await db.exec(
  `set role service_role;insert into members(id,customer) values('${a}','A'),('${b}','B')`,
)
async function value(sql, ...params) {
  return Object.values((await db.query(sql, params)).rows[0])[0]
}
for (const id of [a, b]) {
  assert.equal(await value("select store_draft($1,$2)", id, '{"id":"A"}'), true)
  assert.equal(await value("select store_draft($1,$2)", id, '{"id":"B"}'), false)
}
for (let i = 0; i < 4; i++) assert.equal(await value("select spend_credit($1)", a), i < 3)
for (let i = 0; i < 2; i++)
  await db.exec("select record_payment('A','test',2999,'lifetime',null,0)")
assert.equal(await value("select store_draft($1,$2)", a, '{"id":"B"}'), true)
await db.exec("set role authenticated")
assert.equal(await value("select count(*)::int from drafts"), 2)
assert.equal(await value("select count(*)::int from members"), 1)
assert.equal(await value("select credits from members"), 100)
await assert.rejects(db.exec("update members set credits=9999"))
await assert.rejects(db.exec("select spend_credit('" + a + "',true)"))
await db.close()
console.log("Migration, row isolation, limits and payment deduplication passed")
