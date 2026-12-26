import { strict as assert } from "node:assert"
import { test } from "node:test"
import { FunctionsHttpError } from "@supabase/supabase-js"
import { getDateActionError } from "./dateActionError.ts"

test("reports the status and safe validation message without consuming the response", async () => {
  const response = new Response(JSON.stringify({ error: "Choose a venue in your state", booking: "private" }), { status: 400 })
  const logged: unknown[][] = []
  const original = console.error
  console.error = (...args) => { logged.push(args) }
  try {
    const result = await getDateActionError(new FunctionsHttpError(response))
    assert.ok(result instanceof Error)
    assert.equal(result.message, "Choose a venue in your state")
    assert.deepEqual(logged, [
      ["HTTP status:", 400],
      ["Function response (sanitized):", { error: "Choose a venue in your state" }],
    ])
    assert.equal((await response.json()).booking, "private")
  } finally {
    console.error = original
  }
})

test("redacts unknown and malformed bodies while preserving useful errors", async () => {
  const original = console.error
  const logged: unknown[][] = []
  console.error = (...args) => { logged.push(args) }
  try {
    const error = new FunctionsHttpError(new Response(JSON.stringify({ error: "private booking details" }), { status: 400 }))
    const result = await getDateActionError(error)
    assert.ok(result instanceof Error)
    assert.equal(result.message, "private booking details")
    assert.deepEqual(logged[1], ["Function response (sanitized):", { error: "[redacted or unavailable]" }])

    const invalid = new FunctionsHttpError(new Response("not JSON", { status: 502 }))
    assert.equal(await getDateActionError(invalid), invalid)
    assert.deepEqual(logged[3], ["Function response (sanitized):", { error: "[redacted or unavailable]" }])
    const network = new Error("network error")
    assert.equal(await getDateActionError(network), network)
  } finally {
    console.error = original
  }
})
