import { createClient } from "npm:@supabase/supabase-js@2"
import webpush from "npm:web-push@3.6.7"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405)
  const url = Deno.env.get("SUPABASE_URL")
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!url || !serviceKey) {
    console.error("Date push reminders are not configured")
    return json({ error: "Push reminders are not configured" }, 503)
  }
  const admin = createClient(url, serviceKey)
  const { data: authorized, error: authorizationError } = await admin.rpc("authorize_date_push_job", {
    p_secret: request.headers.get("x-courtium-job-secret") ?? "",
  })
  if (authorizationError) {
    console.error("Date reminder authorization failed:", authorizationError.message)
    return json({ error: "Unable to authorize reminder job" }, 500)
  }
  if (!authorized) return json({ error: "Unauthorized" }, 401)
  const generated = webpush.generateVAPIDKeys()
  const { data: keys, error: keyError } = await admin.rpc("ensure_date_push_vapid", {
    p_public_key: generated.publicKey,
    p_private_key: generated.privateKey,
  })
  if (keyError || !keys?.[0]?.public_key || !keys?.[0]?.private_key) {
    console.error("Date reminder VAPID setup failed:", keyError?.message ?? "Missing key pair")
    return json({ error: "Unable to configure push delivery" }, 500)
  }
  webpush.setVapidDetails(url, keys[0].public_key, keys[0].private_key)
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return json({ error: "Invalid request" }, 400)
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "Invalid request" }, 400)
  if ("healthCheck" in payload && payload.healthCheck === true) return json({ ok: true })
  let sent = 0
  let failed = 0
  for (let batch = 0; batch < 5; batch++) {
    const { data: reminders, error: claimError } = await admin.rpc("claim_date_push_reminders")
    if (claimError) {
      console.error("Date reminder claim failed:", claimError.message)
      return json({ error: "Unable to claim reminders" }, 500)
    }
    if (!reminders?.length) break
    await Promise.all(reminders.map(async (reminder: {
      reminder_id: string; claim_id: string; endpoint: string; p256dh: string; auth_key: string
    }) => {
      let delivered = false
      let expired = false
      let failure = ""
      try {
        await webpush.sendNotification(
          { endpoint: reminder.endpoint, keys: { p256dh: reminder.p256dh, auth: reminder.auth_key } },
          JSON.stringify({ title: "Your soft date is today", body: "Open Courtium to turn on location if you and your date want to connect at your branch." }),
          { TTL: 3600 },
        )
        delivered = true
        sent++
      } catch (error) {
        const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0
        expired = statusCode === 404 || statusCode === 410
        failure = statusCode ? `Push service returned ${statusCode}` : "Push service request failed"
        console.error("Date reminder delivery failed:", failure)
        failed++
      }
      const { error: finishError } = await admin.rpc("finish_date_push_reminder", {
        p_id: reminder.reminder_id,
        p_claim_id: reminder.claim_id,
        p_sent: delivered,
        p_expired: expired,
        p_error: failure || null,
      })
      if (finishError) {
        console.error("Date reminder result could not be saved:", finishError.message)
        failed++
      }
    }))
  }
  return json({ sent, failed }, failed ? 500 : 200)
})
