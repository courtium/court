import { createClient } from "npm:@supabase/supabase-js@2"
import { getCallbackUrl, isCheckoutUrl, matchesPayment, PLANS } from "./payment.mjs"

const appUrl = (Deno.env.get("APP_URL") ?? "").replace(/\/$/, "")
const callbackUrl = getCallbackUrl(Deno.env.get("PAYSTACK_CALLBACK_URL") || appUrl)
const appOrigin = getCallbackUrl(appUrl)?.origin
const allowedOrigins = new Set([appOrigin, callbackUrl?.origin].filter(Boolean))
for (const origin of (Deno.env.get("CORS_ALLOWED_ORIGINS") ?? "").split(",")) {
  if (origin.trim()) allowedOrigins.add(origin.trim().replace(/\/$/, ""))
}
const loopback = appUrl.match(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i)
if (loopback) {
  const alternateHost = loopback[1].toLowerCase() === "localhost" ? "127.0.0.1" : "localhost"
  allowedOrigins.add(`http://${alternateHost}${loopback[2] ?? ""}`)
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin") ?? ""
  const headers = {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } })
  if (request.method === "OPTIONS") return new Response("ok", { headers })
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "")
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user?.email) return json({ error: "Unauthorized" }, 401)
  const user = userData.user
  const email = user.email!

  let body: Record<string, unknown>
  try {
    const parsed = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid request" }, 400)
    body = parsed
  } catch {
    return json({ error: "Invalid request" }, 400)
  }

  if (body.action === "membership-status") {
    const { data, error } = await admin.from("paystack_test_payments")
      .select("plan_name, expires_at").eq("user_id", user.id).eq("status", "success")
      .order("expires_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle()
    if (error || (data && (typeof data.expires_at !== "string" || !Number.isFinite(Date.parse(data.expires_at))))) {
      console.error("Paystack test membership status lookup failed", error)
      return json({ error: "Could not check your test membership date." }, 500)
    }
    return json(data ? { status: "confirmed", planName: data.plan_name, expiresAt: data.expires_at } : { status: "none" })
  }

  const secret = Deno.env.get("PAYSTACK_TEST_SECRET_KEY")
  if (!secret?.startsWith("sk_test_") || !callbackUrl) {
    console.error("Paystack test configuration is missing or invalid")
    return json({ error: "Test payments are not configured." }, 503)
  }

  const { data: payments, error: loadError } = await admin.from("paystack_test_payments")
    .select("*").eq("user_id", user.id).order("created_at", { ascending: false })
  if (loadError) {
    console.error("Paystack test payment lookup failed")
    return json({ error: "Could not check your payment." }, 500)
  }
  const payment = body.action === "verify" && typeof body.reference === "string"
    ? payments.find((item) => item.reference === body.reference)
    : payments.find((item) => item.status === "pending")
  const active = payments.find((item) => item.status === "success" && Date.parse(item.expires_at) > Date.now())

  if (body.action !== "initialize" && body.action !== "verify") return json({ error: "Invalid request" }, 400)
  if (body.action === "verify" && body.reference && !payment) return json({ error: "Payment reference not found." }, 404)
  if (active && (body.action === "initialize" || !payment)) return json({ status: "success", planName: active.plan_name, amountKobo: active.amount_kobo })
  if (payment?.status === "success") {
    return json({ status: Date.parse(payment.expires_at) > Date.now() ? "success" : "expired", planName: payment.plan_name, amountKobo: payment.amount_kobo })
  }
  if (payment?.status === "failed") return json({ status: "failed" })

  const paystack = async (path: string, options: RequestInit = {}) => {
    const response = await fetch(`https://api.paystack.co${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`Paystack HTTP ${response.status}`)
    const data = await response.json()
    if (data?.status !== true || !data.data) throw new Error("Invalid Paystack response")
    return data.data
  }

  try {
    if (payment) {
      const transaction = await paystack(`/transaction/verify/${payment.reference}`)
      if (transaction.status === "success") {
        if (!matchesPayment(transaction, payment, payment.billing_email)) {
          console.error("Paystack test payment verification mismatch")
          return json({ error: "Payment details could not be confirmed. Contact support." }, 502)
        }
        const { data: saved, error: saveError } = await admin.rpc("confirm_paystack_test_payment", {
          p_reference: payment.reference, p_paid_at: transaction.paid_at,
        })
        if (saveError || !saved) throw new Error("Could not save verified payment")
        const { data: confirmed, error: confirmedError } = await admin.from("paystack_test_payments")
          .select("expires_at").eq("reference", payment.reference).single()
        if (confirmedError || !confirmed?.expires_at) throw new Error("Could not load confirmed payment")
        return json({
          status: Date.parse(confirmed.expires_at) > Date.now() ? "success" : "expired",
          planName: payment.plan_name,
          amountKobo: payment.amount_kobo,
        })
      }
      if (["failed", "abandoned", "reversed"].includes(transaction.status)) {
        const { error } = await admin.from("paystack_test_payments").update({ status: "failed" })
          .eq("reference", payment.reference).eq("status", "pending")
        if (error) throw new Error("Could not save failed payment")
        return json({ status: "failed" })
      }
      if (!payment.checkout_url) {
        return json({ error: "A previous checkout could not be initialized. Contact support before trying again." }, 503)
      }
      if (!isCheckoutUrl(payment.checkout_url)) throw new Error("Invalid checkout URL")
      return json({ status: "pending", checkoutUrl: payment.checkout_url, planName: payment.plan_name, amountKobo: payment.amount_kobo })
    }

    if (body.action === "verify") return json({ status: "none" })
    const planName = typeof body.planName === "string" ? body.planName : ""
    const amount = Object.hasOwn(PLANS, planName) ? PLANS[planName] : null
    if (!amount) return json({ error: "Invalid payment plan." }, 400)
    const reference = crypto.randomUUID()
    const { error: insertError } = await admin.from("paystack_test_payments").insert({
      reference, user_id: user.id, plan_name: planName, amount_kobo: amount, billing_email: email,
    })
    if (insertError) {
      console.error("Could not create Paystack test payment")
      return json({ error: "A payment may already be in progress. Please check its status." }, 409)
    }
    const callback = new URL(callbackUrl)
    callback.searchParams.set("paystack_return", "1")
    const initialized = await paystack("/transaction/initialize", {
      method: "POST",
      body: JSON.stringify({
        email, amount, currency: "NGN", reference, callback_url: callback.toString(),
      }),
    })
    if (initialized.reference !== reference || !isCheckoutUrl(initialized.authorization_url)) {
      throw new Error("Invalid Paystack initialization response")
    }
    const { error: updateError } = await admin.from("paystack_test_payments")
      .update({ checkout_url: initialized.authorization_url }).eq("reference", reference).eq("status", "pending")
    if (updateError) throw new Error("Could not save checkout")
    return json({ status: "pending", checkoutUrl: initialized.authorization_url, planName, amountKobo: amount })
  } catch (error) {
    console.error("Paystack test payment error:", error instanceof Error ? error.message : "unknown error")
    return json({ error: "Could not contact or confirm Paystack. Please check your payment status before retrying." }, 502)
  }
})
