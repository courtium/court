import { createClient } from "npm:@supabase/supabase-js@2"

const appUrl = Deno.env.get("REFERRAL_APP_URL") ?? ""
const allowedOrigins = new Set((Deno.env.get("CORS_ALLOWED_ORIGINS") ?? "").split(",").map((origin) => origin.trim()).filter(Boolean))
try {
  const origin = new URL(Deno.env.get("APP_URL") ?? "")
  allowedOrigins.add(origin.origin)
} catch {
  console.error("APP_URL is invalid; referral access requires another allowed origin")
}
let signupUrl: URL | null = null
try {
  const parsed = new URL(appUrl)
  if (!parsed.username && !parsed.password && !parsed.search && !parsed.hash &&
      (parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname)))) {
    signupUrl = parsed
    allowedOrigins.add(parsed.origin)
  }
} catch {
  console.error("REFERRAL_APP_URL is invalid")
}
if (signupUrl && ["localhost", "127.0.0.1"].includes(signupUrl.hostname)) {
  const alternate = new URL(signupUrl.origin)
  alternate.hostname = signupUrl.hostname === "localhost" ? "127.0.0.1" : "localhost"
  allowedOrigins.add(alternate.origin)
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin") ?? ""
  const headers = {
    ...(allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } })
  if (request.method === "OPTIONS") return new Response("ok", { headers })
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405)
  if (!signupUrl) return json({ error: "Invitations are not configured." }, 503)

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "")
  const { data: userData, error: authError } = await admin.auth.getUser(token)
  if (authError || !userData.user) return json({ error: "Unauthorized" }, 401)
  let body: { action?: unknown; email?: unknown }
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid request" }, 400)
    body = parsed as { action?: unknown; email?: unknown }
  } catch {
    return json({ error: "Invalid request" }, 400)
  }
  if (body.action !== "details" && body.action !== "send") return json({ error: "Invalid request" }, 400)
  const { data: identity, error: identityError } = await admin.from("referral_ids")
    .select("referral_number").eq("user_id", userData.user.id).maybeSingle()
  if (identityError || !identity || !Number.isSafeInteger(identity.referral_number) || identity.referral_number < 1) {
    console.error("Referral ID lookup failed", identityError)
    return json({ error: "Could not load your referral ID." }, 500)
  }
  const referralId = String(identity.referral_number).padStart(3, "0")
  const inviteUrl = new URL(signupUrl)
  inviteUrl.searchParams.set("ref", referralId)
  if (body.action === "details") return json({ referralId, inviteUrl: inviteUrl.toString() })

  const email = typeof body.email === "string" ? body.email.trim() : ""
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
    return json({ error: "Enter a valid email address." }, 400)
  }
  if (["localhost", "127.0.0.1"].includes(inviteUrl.hostname)) {
    return json({ error: "A public app URL is required to send invitations." }, 503)
  }
  const key = Deno.env.get("RESEND_API_KEY")
  const from = Deno.env.get("EMAIL_FROM")
  if (!key || !from) return json({ error: "Invitation email is not configured." }, 503)
  const { data: allowed, error: limitError } = await admin.rpc("reserve_referral_invite", { p_user_id: userData.user.id })
  if (limitError) {
    console.error("Referral invitation rate limit failed", limitError)
    return json({ error: "Could not send your invitation." }, 500)
  }
  if (!allowed) return json({ error: "Too many invitations. Please try again in an hour." }, 429)
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [email], subject: "You're invited to join Courtium",
        text: `A Courtium member has invited you to join. Create an account at ${inviteUrl.toString()}`,
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`Email delivery HTTP ${response.status}`)
    return json({ sent: true })
  } catch (error) {
    console.error("Referral invitation delivery failed", error)
    return json({ error: "Could not send your invitation. Please try again." }, 502)
  }
})
