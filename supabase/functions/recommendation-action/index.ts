import { createClient } from "npm:@supabase/supabase-js@2"

const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/$/, "")

const allowedOrigins = new Set([APP_URL])
for (const origin of (Deno.env.get("CORS_ALLOWED_ORIGINS") ?? "").split(",")) {
  if (origin.trim()) allowedOrigins.add(origin.trim().replace(/\/$/, ""))
}
const loopback = APP_URL.match(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i)
if (loopback) {
  const alternateHost = loopback[1].toLowerCase() === "localhost" ? "127.0.0.1" : "localhost"
  allowedOrigins.add(`http://${alternateHost}${loopback[2] ?? ""}`)
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY")
  const from = Deno.env.get("EMAIL_FROM")
  if (!apiKey || !from) throw new Error("Email delivery is not configured")

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  })
  if (!response.ok) throw new Error(`Email delivery failed (${response.status})`)
}

const button = (href: string, label: string) =>
  `<p><a href="${href}" style="background:#147b86;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${label}</a></p>`

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })

const formatTime = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "am" : "pm"} WAT`
}

function softDateTipsHtml(name: string, partner: string, date: string, time: string | null, venue: string, address: string | null) {
  return `
    <div style="background:#f0f5f6;padding:32px 16px;font-family:Arial,sans-serif;color:#183d4d">
      <div style="max-width:580px;margin:auto;background:#fff;border:1px solid #d9e3e7;border-radius:20px;overflow:hidden">
        <div style="padding:24px 32px;border-bottom:1px solid #d9e3e7;color:#16838a;font-size:24px">◉ &nbsp;Courtium</div>
        <div style="padding:28px 40px 48px">
          <h1 style="font-size:25px;margin:0 0 16px">Your soft date is confirmed</h1>
          <p style="color:#7892a0">Hi ${escapeHtml(name || "there")}, here are a few things to help you prepare for your date with ${escapeHtml(partner || "your match")}.</p>
          <div style="background:#e8f4f3;border-radius:12px;padding:20px;margin:28px 0">
            <div style="color:#7892a0;font-size:12px;font-weight:bold">Soft date</div>
            <div style="color:#16838a;font-weight:bold;margin-top:8px">${escapeHtml(formatDate(date))} · ${escapeHtml(venue)}${time ? ` · ${escapeHtml(formatTime(time))}` : " · Time not specified"}</div>
            <div style="font-size:12px;margin-top:8px">${address ? escapeHtml(address) : "The specific branch has not been chosen yet."}</div>
          </div>
          <h3 style="font-size:16px">Soft Date Tips</h3>
          <ul style="font-size:14px;line-height:1.9;padding-left:22px"><li>Meet at the agreed public location.</li><li>Keep your phone charged and accessible.</li><li>Let someone you trust know where you are going.</li></ul>
          <h3 style="font-size:16px;margin-top:28px">Possible questions</h3>
          <ul style="font-size:14px;line-height:1.9;padding-left:22px"><li>What does a meaningful relationship look like to you?</li><li>What values matter most to you in a partner?</li><li>What are you building toward in the next few years?</li></ul>
          <div style="background:#fff8ed;border:1px solid #f4d49b;border-radius:12px;padding:18px;margin-top:28px;font-size:13px;line-height:1.6">
            <strong style="color:#cd8525">Safety reminder</strong>
            <p style="margin-bottom:0">If you feel in danger or notice anything unusual, use Report User in Courtium. If you are in immediate danger, contact local emergency services.</p>
          </div>
          ${button(`${APP_URL}/?open=report`, "Report a user")}
        </div>
      </div>
    </div>`
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin") ?? ""
  const corsHeaders = {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })

  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "")
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json({ error: "Unauthorized" }, 401)
  const actorId = userData.user.id

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return json({ error: "Invalid request" }, 400)
  }

  const action = String(body.action ?? "")
  const isUuid = (v: unknown): v is string =>
    typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

  const recommendationActions = ["invite", "not_interested", "accept", "decline"]
  const dateActions = ["date_create", "date_confirm", "date_cancel"]

  if (recommendationActions.includes(action)) {
    if (!isUuid(body.candidateUserId)) return json({ error: "Invalid request" }, 400)

    const { data: verification, error: verificationError } = await admin
      .from("sandbox_identity_verifications").select("user_id").eq("user_id", actorId).maybeSingle()
    if (verificationError) {
      console.error("Identity verification status check failed")
      return json({ error: "Could not check identity verification status." }, 500)
    }
    if (!verification) return json({ error: "Identity verification is required." }, 403)

    const { data, error } = await admin.rpc("process_ideal_recommendation_action", {
      p_action: action,
      p_actor_user_id: actorId,
      p_candidate_user_id: body.candidateUserId,
    })
    if (error) return json({ error: error.message }, 400)

    const result = Array.isArray(data) ? data[0] : data
    if (!result?.action_performed || !result.notification_email) return json({ ok: true })

    try {
      if (action === "invite") {
        await sendEmail(
          result.notification_email,
          `${result.notification_first_name} is interested in you`,
          `<p>${escapeHtml(result.notification_first_name)} is interested in you. Click view to see their profile.</p>${button(
            APP_URL,
            "View",
          )}`,
        )
      } else if (action === "decline") {
        await sendEmail(
          result.notification_email,
          `${result.notification_first_name} has declined your invite`,
          `<p>${escapeHtml(result.notification_first_name)} has declined your invite.</p>`,
        )
      }
    } catch (emailError) {
      console.error("Notification email failed:", emailError)
      return json({ error: "Your action was saved but the notification email could not be sent.", actionCompleted: true })
    }
    return json({ ok: true })
  }

  if (dateActions.includes(action)) {
    const rpcAction = action.replace("date_", "")
    // Ensure times are properly formatted strings if provided
    const times = Array.isArray(body.times) ? body.times : null
    
    // Debug: Log venue details and user state
    let debugVenue = null
    let debugUser = null
    
    if (body.venueId) {
      const { data: venueData } = await admin
        .from("date_venues")
        .select("id, name, state, active, branch_code")
        .eq("id", body.venueId)
      debugVenue = venueData?.[0] || null
      console.log("Venue being used:", debugVenue)
    }
    
    // Log user's profile state
    const { data: userData } = await admin
      .from("onboarding_profiles")
      .select("id, first_name, location_state, gender")
      .eq("user_id", actorId)
    debugUser = userData?.[0] || null
    console.log("Actor profile:", debugUser)
    
    console.log("Date action request:", { 
      action: rpcAction, 
      times, 
      timesLength: times ? times.length : null,
      timesTypes: times ? times.map((t: unknown) => typeof t) : null,
      dates: body.dates, 
      candidateUserId: body.candidateUserId,
      venueId: body.venueId 
    })
    
    const { data, error } = await admin.rpc("process_date_action_with_times", {
      p_action: rpcAction,
      p_actor_user_id: actorId,
      p_other_user_id: isUuid(body.candidateUserId) ? body.candidateUserId : null,
      p_booking_id: isUuid(body.bookingId) ? body.bookingId : null,
      p_dates: Array.isArray(body.dates) ? body.dates : null,
      p_venue_id: isUuid(body.venueId) ? body.venueId : null,
      p_chosen_date: typeof body.chosenDate === "string" ? body.chosenDate : null,
      p_times: times,
    })
    console.log("Process date action response:", { data, error })
    if (error) {
      console.error("Process date action error:", { 
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
      })
      
      // Provide more helpful error message for venue issues
      if (error.message.includes("Choose a venue in your state")) {
        const debugInfo = {
          error: error.message,
          selectedVenueName: debugVenue?.name,
          selectedVenueState: debugVenue?.state,
          selectedVenueActive: debugVenue?.active,
          userLocationState: debugUser?.location_state,
          userFirstName: debugUser?.first_name,
          venueIdRequested: body.venueId,
          venueBranchCode: debugVenue?.branch_code
        }
        console.error("Venue mismatch details:", debugInfo)
        return json({ error: `${error.message} (Venue: ${debugVenue?.name || 'not found'}, Your state: ${debugUser?.location_state || 'not set'})` })
      }
      
      return json({ error: `${error.message} (Code: ${error.code})` })
    }

    const r = Array.isArray(data) ? data[0] : data
    if (!r) {
      console.error("No data returned from process_date_action_with_times")
      return json({ error: "Date booking could not be processed" })
    }

    try {
      if (r.event === "created") {
        await sendEmail(
          r.other_email,
          `${r.actor_first_name} has accepted your invite`,
          `<p>${escapeHtml(r.actor_first_name)} has accepted your invite. Click Proceed to confirm your soft date.</p>${button(
            `${APP_URL}/?open=dates`,
            "Proceed",
          )}`,
        )
      } else if (r.event === "booked") {
        const venue = r.venue_name ?? "the venue"
        await Promise.all([
          sendEmail(
            r.actor_email,
            "Your soft date is booked: tips and safety",
            softDateTipsHtml(r.actor_first_name, r.other_first_name, r.confirmed_date, r.confirmed_time, venue, r.venue_address),
          ),
          sendEmail(
            r.other_email,
            "Your soft date is booked: tips and safety",
            softDateTipsHtml(r.other_first_name, r.actor_first_name, r.confirmed_date, r.confirmed_time, venue, r.venue_address),
          ),
        ])
      } else if (r.event === "cancelled") {
        await sendEmail(
          r.other_email,
          `${r.actor_first_name} has cancelled your soft date`,
          `<p>${escapeHtml(r.actor_first_name)} has cancelled your soft date.</p>`,
        )
      }
    } catch (emailError) {
      console.error("Date email failed:", emailError)
      return json({ error: "Your action was saved but the notification email could not be sent.", actionCompleted: true })
    }
    return json({ ok: true, event: r.event })
  }

  return json({ error: "Unsupported action" }, 400)
})
