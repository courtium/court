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

function createHandler({ entity = person, registeredProfile = profile, httpStatus = 200, correctionResult = "correction_required", enabled = true, testBypass = false, allowed = true, saveError = null, confirmed = { outcome: "verified", corrected_dob: "1991-01-01" } } = {}) {
  let handler
  const calls = []
  let fetchCalls = 0
  const admin = {
    auth: { getUser: async () => ({ data: { user: { id: "test-user" } }, error: null }) },
    from(table) {
      return {
        select() { return this }, eq() { return this },
        async maybeSingle() { return { data: table === "onboarding_profiles" ? registeredProfile : null, error: null } },
        async upsert(values, options) {
          calls.push({ name: "upsert", table, values, options })
          return { error: saveError }
        },
      }
    },
    rpc(name, args) {
      calls.push({ name, args })
      if (name === "confirm_sandbox_nin_dob_correction") return { single: async () => ({ data: confirmed, error: null }) }
      return Promise.resolve({ data: name === "reserve_sandbox_nin_attempt" ? allowed : name === "prepare_sandbox_nin_dob_correction" ? correctionResult : "verified", error: null })
    },
  }
  const env = {
    DOJAH_APP_ID: testBypass ? undefined : "test", DOJAH_SECRET_KEY: testBypass ? undefined : "test",
    NIN_HASH_SECRET: testBypass ? undefined : Buffer.alloc(32, 1).toString("base64"),
    NIN_TEST_BYPASS: testBypass ? "true" : "false",
    DOJAH_SANDBOX_DOB_CORRECTION: enabled ? "true" : "false",
  }
  runInNewContext(javascript, {
    exports: {}, require: (name) => name === "npm:@supabase/supabase-js@2" ? { createClient: () => admin } : identity,
    Deno: { env: { get: (name) => env[name] }, serve: (fn) => { handler = fn } },
    fetch: async () => {
      fetchCalls++
      return new Response(JSON.stringify({ entity }), { status: httpStatus })
    },
    Request, Response, URL, AbortSignal, crypto: webcrypto, console,
  })
  return { handler, calls, get fetchCalls() { return fetchCalls } }
}

const consent = {
  confirmed: true,
  documentVersion: "2026-12-12.1",
  noticeVersion: "2026-12-12.1",
}

async function request(handler, body = { nin: "70123456789", consent }) {
  const response = await handler(new Request("https://example.test", {
    method: "POST", headers: { Authorization: "Bearer test", "Content-Type": "application/json" }, body: JSON.stringify(body),
  }))
  return { status: response.status, data: await response.json() }
}

test("matching data is verified and a missing NIN is reported distinctly", async () => {
  const valid = createHandler()
  assert.equal((await request(valid.handler)).data.outcome, "verified")
  assert.equal(valid.calls.some(({ name }) => name === "record_consent"), true)
  assert.equal(valid.calls.at(-1).name, "save_sandbox_nin_verification")
  assert.equal((await request(createHandler({ httpStatus: 404 }).handler)).data.outcome, "not_found")
})

test("NIN consent is required by the backend", async () => {
  const mock = createHandler()
  const response = await request(mock.handler, { nin: "70123456789" })
  assert.equal(response.status, 400)
  assert.equal(response.data.error, "Consent is required before identity verification.")
  assert.equal(mock.calls.some(({ name }) => name === "record_consent"), false)
  assert.equal(mock.calls.some(({ name }) => name === "save_sandbox_nin_verification"), false)
})

test("test bypass accepts any 11 digits without calling Dojah or storing the input", async () => {
  for (const nin of ["00000000000", "12345678901"]) {
    const mock = createHandler({ testBypass: true })
    assert.equal((await request(mock.handler, { nin, consent })).data.outcome, "verified")
    assert.equal(mock.fetchCalls, 0)
    assert.equal(mock.calls.some(({ name }) => name === "reserve_sandbox_nin_attempt"), true)
    const saved = mock.calls.find(({ name }) => name === "upsert")
    assert.equal(saved.table, "sandbox_identity_verifications")
    assert.equal(saved.values.user_id, "test-user")
    assert.equal(saved.values.test_bypass, true)
    assert.equal(JSON.stringify(saved).includes(nin), false)
    assert.equal(saved.options.ignoreDuplicates, true)
  }
})

test("test bypass rejects invalid input and surfaces persistence errors", async () => {
  const invalid = createHandler({ testBypass: true })
  assert.equal((await request(invalid.handler, { nin: "123", consent })).data.verified, false)
  assert.equal(invalid.calls.some(({ name }) => name === "upsert"), false)
  const failed = createHandler({ testBypass: true, saveError: { message: "database error" } })
  assert.equal((await request(failed.handler, { nin: "00000000000", consent })).status, 500)
})

test("test bypass retains consent, age and attempt checks", async () => {
  const noConsent = createHandler({ testBypass: true })
  assert.equal((await request(noConsent.handler, { nin: "00000000000" })).status, 400)
  const underage = createHandler({ testBypass: true, registeredProfile: { ...profile, date_of_birth: "2099-01-01" } })
  assert.equal((await request(underage.handler)).data.verified, false)
  const limited = createHandler({ testBypass: true, allowed: false })
  assert.match((await request(limited.handler)).data.error, /Too many attempts/)
  for (const mock of [noConsent, underage, limited]) {
    assert.equal(mock.calls.some(({ name }) => name === "upsert"), false)
    assert.equal(mock.fetchCalls, 0)
  }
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
