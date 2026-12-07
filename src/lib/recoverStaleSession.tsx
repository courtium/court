import { supabase } from "./supabaseClient"

export async function recoverStaleSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) return { session: null, user: null }

  const { data, error } = await supabase.auth.getUser()
  if (error) {
    console.warn("Stale session detected, clearing local auth:", error.message)
    await supabase.auth.signOut({ scope: "local" })
    return { session: null, user: null }
  }

  return { session, user: data.user ?? null }
}