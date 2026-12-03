// Asking the database for the four small summaries (database/08-read-functions.sql).
// Takes the Supabase client as an argument, so the unit tests can pass a fake one.
//
// Each answer comes back in the same shape the app would work out itself
// (src/lib/summaries.js), or null when the function is not installed yet or the
// call failed: then the app falls back to working it out from the records.
import { tripSpaceFromRows, waitingFromRows, carrierRatingsFromRows, totalsFromJson } from './summaries.js'

// A function that is not installed is not asked again until the page reloads.
export const notInstalled = new Set()

export async function callSummary(supabase, name, convert) {
  if (notInstalled.has(name)) return null
  try {
    const { data, error } = await supabase.rpc(name)
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') notInstalled.add(name)
      return null
    }
    if (data == null) return null
    return convert(data)
  } catch {
    return null
  }
}

export async function loadSummaries(supabase) {
  const [tripSpace, waiting, carrierRatings, totals] = await Promise.all([
    callSummary(supabase, 'trip_space', tripSpaceFromRows),
    callSummary(supabase, 'waiting_parcels', waitingFromRows),
    callSummary(supabase, 'carrier_ratings', carrierRatingsFromRows),
    callSummary(supabase, 'dashboard_totals', totalsFromJson),
  ])
  return { tripSpace, waiting, carrierRatings, totals }
}
