import { FunctionsHttpError } from "@supabase/supabase-js"

const SAFE_ERRORS = new Set(["Choose a venue in your state"])

export async function getDateActionError(error: unknown): Promise<unknown> {
  if (!(error instanceof FunctionsHttpError)) return error

  const response = error.context
  let message: string | null = null
  try {
    const body: unknown = await response.clone().json()
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string" && body.error.trim()) {
      message = body.error
    }
  } catch {
    // A non-JSON or unreadable response is reported without its contents.
  }

  console.error("HTTP status:", response.status)
  console.error("Function response (sanitized):", {
    error: message && SAFE_ERRORS.has(message) ? message : "[redacted or unavailable]",
  })

  if (!message) return error
  const failure = new Error(message)
  failure.name = "DateActionError"
  return failure
}
