import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bfjbjfrchoqmluqubdil.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJmamJqZnJjaG9xbWx1cXViZGlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MzkxNDgsImV4cCI6MjEwODAxNTE0OH0.MiFaOicCUbu15mnEB6r4mpK0ji9wPQByezy4LlZIJ_k'
)

// Get a few venue samples
const { data: venues, error: venueError } = await supabase
  .from('date_venues')
  .select('id, name, state, branch_code, active')
  .eq('active', true)
  .limit(10)

console.log('Sample venues:')
if (venues) {
  venues.forEach(v => {
    console.log(`  ${v.name}: state="${v.state}" (${v.branch_code})`)
  })
} else {
  console.log('Error:', venueError)
}

// Get Gwarimpa venue specifically
const { data: gwarimpa } = await supabase
  .from('date_venues')
  .select('id, name, state, branch_code, active')
  .ilike('name', '%Gwarimpa%')

console.log('\nGwarimpa venue:')
if (gwarimpa && gwarimpa.length > 0) {
  gwarimpa.forEach(v => {
    console.log(`  ${v.name}: state="${v.state}" (${v.branch_code})`)
  })
} else {
  console.log('  Not found')
}

// Check Oluwatobi's profile
const { data: { user: authUser } } = await supabase.auth.getUser()
console.log('\nCurrent auth user:', authUser?.id)

// Try to get Oluwatobi's profile by querying profiles and looking for first_name
const { data: profiles } = await supabase
  .from('onboarding_profiles')
  .select('user_id, first_name, location_state, gender')
  .ilike('first_name', '%oluwatobi%')

console.log('\nProfiles with "oluwatobi":')
if (profiles && profiles.length > 0) {
  profiles.forEach(p => {
    console.log(`  ${p.first_name}: state="${p.location_state}" (${p.gender})`)
  })
} else {
  console.log('  Not found')
}

console.log('\nAll venue state values:')
const { data: allVenues } = await supabase
  .from('date_venues')
  .select('state, count(*)')
  .eq('active', true)
  .textSearch('state')

// Just get all and count manually
const { data: allActiveVenues } = await supabase
  .from('date_venues')
  .select('state')
  .eq('active', true)

if (allActiveVenues) {
  const stateCount = {}
  allActiveVenues.forEach(v => {
    const state = v.state || '(empty)'
    stateCount[state] = (stateCount[state] || 0) + 1
  })
  
  Object.entries(stateCount).forEach(([state, count]) => {
    console.log(`  "${state}": ${count} venues`)
  })
}
