import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import ts from "typescript"

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8")
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function setup({ user = { id: "member-1" }, number = 1, allowed = true, emailOk = true, appUrl = "https://app.example.test/" } = {}) {
  let handler
  const calls = []
  const query = {
    select() { return this }, eq(column, value) { calls.push([column, value]); return this },
    async maybeSingle() { return { data: { referral_number: number }, error: null } },
  }
  const admin = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: () => query,
    rpc: async (name, args) => { calls.push([name, args.p_user_id]); return { data: allowed, error: null } },
  }
  const env = { APP_URL: appUrl, REFERRAL_APP_URL: appUrl, RESEND_API_KEY: "test", EMAIL_FROM: "test@example.test" }
  runInNewContext(javascript, {
    exports: {}, require: () => ({ createClient: () => admin }),
    Deno: { env: { get: (name) => env[name] }, serve: (fn) => { handler = fn } },
    fetch: async (_url, options) => { calls.push(["email", JSON.parse(options.body)]); return new Response("", { status: emailOk ? 200 : 500 }) },
    Request, Response, URL, AbortSignal, console,
  })
  return { handler, calls }
}

async function request(handler, body) {
  const response = await handler(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer test" }, body: JSON.stringify(body) }))
  return { status: response.status, data: await response.json() }
}

test("details are scoped to the signed-in user and IDs retain all digits", async () => {
  for (const [number, id] of [[1, "001"], [1000, "1000"]]) {
    const mock = setup({ number })
    const result = await request(mock.handler, { action: "details" })
    assert.deepEqual(result.data, { referralId: id, inviteUrl: `https://app.example.test/?ref=${id}` })
    assert.deepEqual(mock.calls[0], ["user_id", "member-1"])
  }
  assert.equal((await request(setup({ user: null }).handler, { action: "details" })).status, 401)
})

test("email uses the server-generated link and is rate limited", async () => {
  const mock = setup()
  assert.equal((await request(mock.handler, { action: "send", email: "friend@example.test", inviteUrl: "https://evil.example/" })).data.sent, true)
  assert.match(mock.calls.find(([name]) => name === "email")[1].text, /https:\/\/app\.example\.test\/\?ref=001/)
  assert.equal((await request(setup({ allowed: false }).handler, { action: "send", email: "friend@example.test" })).status, 429)
  assert.equal((await request(setup().handler, { action: "send", email: "not-an-email" })).status, 400)
  assert.equal((await request(setup({ appUrl: "http://localhost:8443/" }).handler, { action: "send", email: "friend@example.test" })).status, 503)
  assert.equal((await request(setup({ emailOk: false }).handler, { action: "send", email: "friend@example.test" })).status, 502)
})
