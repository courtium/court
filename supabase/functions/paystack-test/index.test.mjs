import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import * as payment from "./payment.mjs"

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8")
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function createHandler({ row = null, lookupError = null, user = { id: "member-1", email: "member@example.test" } } = {}) {
  const filters = []
  let handler
  const query = {
    select(columns) { assert.equal(columns, "plan_name, expires_at"); return this },
    eq(column, value) { filters.push([column, value]); return this },
    order(column, options) { assert.equal(column, "expires_at"); assert.deepEqual({ ...options }, { ascending: false, nullsFirst: false }); return this },
    limit(count) { assert.equal(count, 1); return this },
    async maybeSingle() { return { data: row, error: lookupError } },
  }
  const admin = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from(table) { assert.equal(table, "paystack_test_payments"); return query },
  }
  runInNewContext(javascript, {
    exports: {},
    require: (name) => name === "npm:@supabase/supabase-js@2" ? { createClient: () => admin } : payment,
    Deno: { env: { get: () => "" }, serve: (fn) => { handler = fn } },
    Request, Response, URL, AbortSignal, console,
  })
  return { handler, filters }
}

async function statusRequest(handler) {
  return handler(new Request("https://example.test", {
    method: "POST",
    headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "membership-status" }),
  }))
}

test("membership status returns only the signed-in member's latest confirmed test payment", async () => {
  const { handler, filters } = createHandler({ row: { plan_name: "Premium Plan", expires_at: "2027-12-01T10:00:00Z" } })
  const response = await statusRequest(handler)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: "confirmed", planName: "Premium Plan", expiresAt: "2027-12-01T10:00:00Z" })
  assert.deepEqual(filters, [["user_id", "member-1"], ["status", "success"]])
})

test("membership status handles absent payments and rejects unauthorized requests", async () => {
  assert.deepEqual(await (await statusRequest(createHandler().handler)).json(), { status: "none" })
  assert.equal((await statusRequest(createHandler({ user: null }).handler)).status, 401)
})

test("membership status surfaces lookup errors and malformed expiry dates", async () => {
  for (const options of [{ lookupError: { message: "lookup failed" } }, { row: { expires_at: null } }]) {
    assert.equal((await statusRequest(createHandler(options).handler)).status, 500)
  }
})
