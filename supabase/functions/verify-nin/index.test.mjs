import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { webcrypto } from "node:crypto"
import ts from "typescript"
import * as identity from "./identity.mjs"

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8")
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const profile = { first_name: "John", surname: "Doe", gender: "male", date_of_birth: "1990-01-01" }
const person = { first_name: "John", last_name: "Doe", gender: "M", date_of_birth: "1990-01-01" }

function createHandler({ entity = person, httpStatus = 200, correctionResult = "correction_required", enabled = true, confirmed = { outcome: "verified", corrected_dob: "1991-01-01" } } = {}) {
  let handler
  const calls = []
  const admin = {
    auth: { getUser: async () => ({ data: { user: { id: "test-user" } }, error: null }) },
    from(table) {
      return {
        select() { return this }, eq() { return this },
        async maybeSingle() { return { data: table === "onboarding_profiles" ? profile : null, error: null } },
      }
    },
    rpc(name, args) {
      calls.push({ name, args })
      if (name === "confirm_sandbox_nin_dob_correction") return { single: async () => ({ data: confirmed, error: null }) }
      return Promise.resolve({ data: name === "reserve_sandbox_nin_attempt" ? true : name === "prepare_sandbox_nin_dob_correction" ? correctionResult : "verified", error: null })
    },
  }
  const env = {
    DOJAH_APP_ID: "test", DOJAH_SECRET_KEY: "test", NIN_HASH_SECRET: Buffer.alloc(32, 1).toString("base64"),
    DOJAH_SANDBOX_DOB_CORRECTION: enabled ? "true" : "false",
  }
  runInNewContext(javascript, {
    exports: {}, require: (name) => name === "npm:@supabase/supabase-js@2" ? { createClient: () => admin } : identity,
    Deno: { env: { get: (name) => env[name] }, serve: (fn) => { handler = fn } },
    fetch: async () => new Response(JSON.stringify({ entity }), { status: httpStatus }),
    Request, Response, URL, AbortSignal, crypto: webcrypto, console,
  })
  return { handler, calls }
}

async function request(handler, body = { nin: "70123456789" }) {
  const response = await handler(new Request("https://example.test", {
    method: "POST", headers: { Authorization: "Bearer test", "Content-Type": "application/json" }, body: JSON.stringify(body),
  }))
  return { status: response.status, data: await response.json() }
}

test("matching data is verified and a missing NIN is reported distinctly", async () => {
  const valid = createHandler()
  assert.equal((await request(valid.handler)).data.outcome, "verified")
  assert.equal(valid.calls.at(-1).name, "save_sandbox_nin_verification")
  assert.equal((await request(createHandler({ httpStatus: 404 }).handler)).data.outcome, "not_found")
})

test("DOB mismatch is staged without verifying or storing the raw NIN", async () => {
  for (const result of ["correction_required", "age_blocked"]) {
    const mock = createHandler({ entity: { ...person, date_of_birth: "1991-01-01" }, correctionResult: result })
    assert.equal((await request(mock.handler)).data.outcome, result)
    const call = mock.calls.at(-1)
    assert.equal(call.name, "prepare_sandbox_nin_dob_correction")
    assert.equal(call.args.p_provider_dob, "1991-01-01")
    assert.match(call.args.p_nin_hash, /^[a-f0-9]{64}$/)
    assert.equal(JSON.stringify(call.args).includes("70123456789"), false)
  }
  assert.equal((await request(createHandler({ entity: { ...person, date_of_birth: "1991-01-01" }, enabled: false }).handler)).status, 503)
})

test("name or gender mismatch cannot prepare a DOB correction", async () => {
  const mock = createHandler({ entity: { ...person, gender: "female", date_of_birth: "1991-01-01" } })
  assert.equal((await request(mock.handler)).data.verified, false)
  assert.equal(mock.calls.some(({ name }) => name === "prepare_sandbox_nin_dob_correction"), false)
})

test("confirmation uses the signed-in user and returns the corrected DOB", async () => {
  const mock = createHandler()
  assert.deepEqual((await request(mock.handler, { action: "confirm-dob" })).data, { outcome: "verified", correctedDob: "1991-01-01" })
  assert.equal(mock.calls[0].args.p_user_id, "test-user")
  assert.equal((await request(createHandler({ enabled: false }).handler, { action: "confirm-dob" })).status, 503)
})
