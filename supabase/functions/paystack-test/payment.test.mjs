import { test } from "node:test"
import assert from "node:assert/strict"
import { getCallbackUrl, isCheckoutUrl, matchesPayment, PLANS } from "./payment.mjs"

const payment = { reference: "test-reference", amount_kobo: PLANS["Premium Plan"] }
const transaction = {
  reference: "test-reference", amount: 1000000, currency: "NGN", status: "success",
  paid_at: "2026-12-01T10:00:00Z", customer: { email: "member@example.test" },
}

test("accepts only a confirmed payment matching the stored transaction and billing email", () => {
  assert.equal(matchesPayment(transaction, payment, "MEMBER@example.test"), true)
  for (const patch of [
    { status: "pending" }, { reference: "other" }, { amount: 1 }, { currency: "USD" },
    { customer: { email: "other@example.test" } }, { paid_at: null }, { paid_at: "invalid" },
  ]) {
    assert.equal(matchesPayment({ ...transaction, ...patch }, payment, "member@example.test"), false)
  }
})

test("continues to verify existing payments at their original price", () => {
  const oldPayment = { ...payment, amount_kobo: 500000 }
  assert.equal(matchesPayment({ ...transaction, amount: 500000 }, oldPayment, "member@example.test"), true)
  assert.equal(matchesPayment(transaction, oldPayment, "member@example.test"), false)
})

test("verifies Diaspora payments at the configured yearly price", () => {
  const diasporaPayment = {
    reference: "diaspora-reference",
    amount_kobo: PLANS["Diaspora Plan"],
  }
  const diasporaTransaction = {
    ...transaction,
    reference: diasporaPayment.reference,
    amount: diasporaPayment.amount_kobo,
  }
  assert.equal(diasporaPayment.amount_kobo, 3000000)
  assert.equal(matchesPayment(diasporaTransaction, diasporaPayment, "member@example.test"), true)
  assert.equal(matchesPayment({ ...diasporaTransaction, amount: 2000000 }, diasporaPayment, "member@example.test"), false)
})

test("accepts only secure Paystack checkout URLs", () => {
  assert.equal(isCheckoutUrl("https://checkout.paystack.com/example"), true)
  for (const value of [
    "http://checkout.paystack.com/example", "https://checkout.paystack.com.example.test/",
    "https://checkout.paystack.com@evil.example/", "javascript:alert(1)", null,
  ]) assert.equal(isCheckoutUrl(value), false)
})

test("accepts HTTPS callback URLs and local HTTP, but rejects unsafe or malformed URLs", () => {
  const callback = getCallbackUrl("https://example.ngrok-free.dev/?source=test")
  assert.equal(callback?.origin, "https://example.ngrok-free.dev")
  assert.equal(callback?.searchParams.get("source"), "test")
  assert.equal(getCallbackUrl("http://localhost:8443")?.origin, "http://localhost:8443")
  assert.equal(getCallbackUrl("http://127.0.0.1:8443")?.origin, "http://127.0.0.1:8443")
  for (const value of ["http://example.test", "https://user:pass@example.test", "https://example.test/#page", "invalid", ""]) {
    assert.equal(getCallbackUrl(value), null)
  }
})
