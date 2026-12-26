import { createClient } from '@supabase/supabase-js'

// Use service role key to bypass RLS
const supabase = createClient(
  'https://bfjbjfrchoqmluqubdil.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJmamJqZnJjaG9xbWx1cXViZGlsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczMTI0OTQyOSwiZXhwIjoyMDQ2NjI1NDI5fQ.6xEPwXe-FZXR_rQyQnL5vXOFCfHMSqwVkqN0CtJx_Zg'
)

console.log('Querying Gwarimpa venue...')

const { data: gwarimpa, error: gwError } = await supabase
  .from('date_venues')
  .select('id, name, state, branch_code, active')
  .ilike('name', '%Gwarimpa%')

if (gwError) {
  console.log('Error querying Gwarimpa:', gwError)
} else if (gwarimpa && gwarimpa.length > 0) {
  console.log('Found Gwarimpa:', JSON.stringify(gwarimpa[0], null, 2))
} else {
  console.log('Gwarimpa not found')
}

console.log('\nChecking all venue states...')

const { data: allVenues, error: allError } = await supabase
  .from('date_venues')
  .select('state')
  .eq('active', true)

if (allError) {
  console.log('Error querying all venues:', allError)
} else if (allVenues) {
  const stateCount = {}
  allVenues.forEach(v => {
    const state = v.state || '(empty)'
    stateCount[state] = (stateCount[state] || 0) + 1
  })
  
  console.log('Venue state distribution:')
  Object.entries(stateCount).sort().forEach(([state, count]) => {
    console.log(`  "${state}": ${count} venues`)
  })
}

console.log('\nSample of venues with state values...')

const { data: sample, error: sampleError } = await supabase
  .from('date_venues')
  .select('name, state, branch_code')
  .eq('active', true)
  .limit(10)

if (sampleError) {
  console.log('Error querying sample:', sampleError)
} else if (sample) {
  sample.forEach(v => {
    console.log(`  ${v.name}: state="${v.state}"`)
  })
}
