// Asking the database for the four small summaries (database/08-read-functions.sql).
// Takes the Supabase client as an argument, so the unit tests can pass a fake one.
//
// Each answer comes back in the same shape the app would work out itself
// (src/lib/summaries.js), or null when the call failed (or the function is not
// installed). A failed call is NOT answered from the records this account can
// read: the app says it is unavailable and offers a retry (src/lib/availability.js).
// An empty but successful answer is a valid result, not a failure.
import { tripSpaceFromRows, waitingFromRows, carrierRatingsFromRows, totalsFromJson } from './summaries.js'

export async function callSummary(supabase, name, convert) {
  try {
    const { data, error } = await supabase.rpc(name)
    if (error) return null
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
