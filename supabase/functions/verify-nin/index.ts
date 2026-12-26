import { createClient } from "npm:@supabase/supabase-js@2"
import { hashNin, isAdultIdentity, isIdentityRecord, isValidNin, matchesIdentityDetails, parseDate } from "./identity.mjs"

const appUrl = (Deno.env.get("APP_URL") ?? "").replace(/\/$/, "")
const allowedOrigins = new Set([appUrl])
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
  if (userError || !userData.user) return json({ error: "Unauthorized" }, 401)
  const userId = userData.user.id

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: "Invalid request" }, 400)
  }
  const action = typeof body === "object" && body !== null && "action" in body ? body.action : "verify"
  if (action === "confirm-dob") {
    if (Deno.env.get("DOJAH_SANDBOX_DOB_CORRECTION") !== "true") {
      return json({ error: "Sandbox date correction is not enabled for this test environment." }, 503)
    }
    const { data, error } = await admin.rpc("confirm_sandbox_nin_dob_correction", { p_user_id: userId }).single()
    if (error || !data) {
      console.error("Could not confirm sandbox date correction")
      return json({ error: "Identity verification is temporarily unavailable." }, 500)
    }
    if (data.outcome === "verified" && parseDate(data.corrected_dob)) {
      return json({ outcome: "verified", correctedDob: data.corrected_dob })
    }
    if (data.outcome === "expired" || data.outcome === "profile_changed") {
      return json({ outcome: "retry", error: "Your verification expired or your profile changed. Please verify again." })
    }
    if (data.outcome === "age_blocked") return json({ outcome: "age_blocked" })
    if (data.outcome === "blocked" || data.outcome === "duplicate") {
      return json({ outcome: "retry", error: "This identity cannot be used for verification. Please contact support." })
    }
    console.error("Unexpected sandbox date correction result")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  if (action !== "verify") return json({ error: "Invalid request" }, 400)
  const consent = typeof body === "object" && body !== null && "consent" in body ? body.consent : null
  const consentConfirmed =
    typeof consent === "object" && consent !== null &&
    "confirmed" in consent && consent.confirmed === true &&
    "documentVersion" in consent && consent.documentVersion === "2026-12-12.1" &&
    "noticeVersion" in consent && consent.noticeVersion === "2026-12-12.1"
  if (!consentConfirmed) return json({ error: "Consent is required before identity verification." }, 400)
  const { error: consentError } = await admin.rpc("record_consent", {
    p_user_id: userId,
    p_consent_type: "nin_verification",
    p_document_version: "2026-12-12.1",
    p_notice_version: "2026-12-12.1",
    p_source: "recommendation_verification",
    p_metadata: { age_confirmed: true },
  })
  if (consentError) {
    console.error("Could not record NIN verification consent")
    return json({ error: "We could not record your consent. Please try again." }, 500)
  }
  const nin = typeof body === "object" && body !== null && "nin" in body ? body.nin : null
  if (typeof nin !== "string" || !isValidNin(nin)) {
    return json({ verified: false, error: "Enter an 11-digit NIN." })
  }

  const { data: existing, error: statusError } = await admin
    .from("sandbox_identity_verifications").select("user_id").eq("user_id", userId).maybeSingle()
  if (statusError) {
    console.error("Could not check sandbox identity verification status")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  if (existing) return json({ outcome: "verified", verified: true })

  const { data: profile, error: profileError } = await admin.from("onboarding_profiles")
    .select("first_name, surname, gender, date_of_birth").eq("user_id", userId).maybeSingle()
  if (profileError || !profile) {
    console.error("Could not load identity profile")
    return json({ error: "Could not load your registered details." }, 500)
  }
  if (!profile.first_name || !profile.surname || !profile.gender || !profile.date_of_birth) {
    return json({ verified: false, error: "Complete your registered name, gender and date of birth before verifying." })
  }

  const testBypass = Deno.env.get("NIN_TEST_BYPASS") === "true"
  const appId = Deno.env.get("DOJAH_APP_ID")
  const secretKey = Deno.env.get("DOJAH_SECRET_KEY")
  const hashKey = Deno.env.get("NIN_HASH_SECRET")
  if (!testBypass && (!appId || !secretKey || !hashKey)) {
    console.error("Dojah sandbox credentials or NIN hash key are not configured")
    return json({ error: "Identity verification is temporarily unavailable." }, 503)
  }
  const { data: allowed, error: attemptError } = await admin.rpc("reserve_sandbox_nin_attempt", { p_user_id: userId })
  if (attemptError) {
    console.error("Could not reserve sandbox verification attempt")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  if (!allowed) return json({ verified: false, error: "Too many attempts. Please try again in 15 minutes." })

  if (testBypass) {
    if (!isAdultIdentity(profile)) {
      return json({ verified: false, error: "You must be at least 18 years old to verify your identity." })
    }
    const { error } = await admin.from("sandbox_identity_verifications")
      .upsert({ user_id: userId, test_bypass: true }, { onConflict: "user_id", ignoreDuplicates: true })
    if (error) {
      console.error("Could not save test bypass verification")
      return json({ error: "Identity verification is temporarily unavailable." }, 500)
    }
    return json({ outcome: "verified", verified: true })
  }

  if (!appId || !secretKey || !hashKey) {
    console.error("Dojah sandbox credentials or NIN hash key are not configured")
    return json({ error: "Identity verification is temporarily unavailable." }, 503)
  }
  let ninHash: string
  try {
    ninHash = await hashNin(nin, hashKey)
  } catch {
    console.error("NIN hash key is invalid")
    return json({ error: "Identity verification is temporarily unavailable." }, 503)
  }

  let response: Response
  try {
    const url = new URL("https://sandbox.dojah.io/api/v1/kyc/nin")
    url.searchParams.set("nin", nin)
    response = await fetch(url, {
      headers: { AppId: appId, Authorization: secretKey },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    console.error("Dojah sandbox request failed")
    return json({ error: "Identity verification is temporarily unavailable." }, 502)
  }
  if (response.status === 404) return json({ outcome: "not_found", verified: false })
  if (!response.ok) {
    console.error(`Dojah sandbox returned HTTP ${response.status}`)
    return json({ error: "Identity verification is temporarily unavailable." }, 502)
  }
  let result: unknown
  try {
    result = await response.json()
  } catch {
    console.error("Dojah sandbox returned invalid JSON")
    return json({ error: "Identity verification is temporarily unavailable." }, 502)
  }
  const entity = typeof result === "object" && result !== null && "entity" in result ? result.entity : null
  if (!isIdentityRecord(entity)) {
    console.error("Dojah sandbox returned an incomplete identity record")
    return json({ error: "Identity verification is temporarily unavailable." }, 502)
  }
  if (!matchesIdentityDetails(profile, entity)) {
    return json({ verified: false, error: "Your NIN name or gender does not match your registered details." })
  }
  const providerDob = parseDate(entity.date_of_birth)
  const profileDob = parseDate(profile.date_of_birth)
  if (!profileDob || !providerDob) {
    return json({ verified: false, error: "Your registered date of birth is invalid. Please contact support." })
  }
  if (profileDob !== providerDob) {
    if (Deno.env.get("DOJAH_SANDBOX_DOB_CORRECTION") !== "true") {
      return json({ error: "Sandbox date correction is not enabled for this test environment." }, 503)
    }
    const { data, error } = await admin.rpc("prepare_sandbox_nin_dob_correction", {
      p_user_id: userId, p_first_name: profile.first_name, p_surname: profile.surname,
      p_gender: profile.gender, p_profile_dob: profile.date_of_birth,
      p_nin_hash: ninHash, p_provider_dob: providerDob,
    })
    if (error) {
      console.error("Could not prepare sandbox date correction")
      return json({ error: "Identity verification is temporarily unavailable." }, 500)
    }
    if (data === "correction_required" || data === "age_blocked") return json({ outcome: data })
    if (data === "profile_changed") return json({ verified: false, error: "Your registered details changed. Please try again." })
    if (data === "duplicate" || data === "blocked") return json({ verified: false, error: "This identity cannot be used for verification. Please contact support." })
    console.error("Unexpected sandbox date correction result")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  if (!isAdultIdentity(entity)) {
    return json({ verified: false, error: "You must be at least 18 years old to verify your identity." })
  }
  const { data: saved, error: saveError } = await admin.rpc("save_sandbox_nin_verification", {
    p_user_id: userId, p_first_name: profile.first_name, p_surname: profile.surname,
    p_gender: profile.gender, p_date_of_birth: profile.date_of_birth, p_nin_hash: ninHash,
  })
  if (saveError) {
    console.error("Could not save sandbox verification")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  if (saved === "profile_changed") return json({ verified: false, error: "Your registered details changed. Please try again." })
  if (saved === "age_blocked") return json({ outcome: "age_blocked" })
  if (saved === "duplicate" || saved === "blocked") {
    return json({ verified: false, error: "This identity cannot be used for verification. Please contact support." })
  }
  if (saved !== "verified") {
    console.error("Unexpected sandbox verification result")
    return json({ error: "Identity verification is temporarily unavailable." }, 500)
  }
  return json({ outcome: "verified", verified: true })
})
