// When the database cannot answer one of the four summary calls
// (database/08-read-functions.sql), the app must say so. It must NOT work the
// answer out from the records this account can read: with real accounts those
// are only the person's own, so the result would look like a global one (for
// example a trip showing 10 kg free when another account has booked 6 kg).
//
// state.summaries exists only with real accounts. There, an entry that is null
// means "the call failed"; an empty answer (no trips booked, no ratings, no
// waiting parcels) is a valid result and is NOT null. In the demo there is no
// state.summaries, and everything is worked out on this device as before.
const failed = (state, key) => Boolean(state.summaries) && state.summaries[key] == null

export const capacityUnavailable = (state) => failed(state, 'tripSpace')
export const ratingsUnavailable = (state) => failed(state, 'carrierRatings')
export const totalsUnavailable = (state) => failed(state, 'totals')
export const waitingUnavailable = (state) => failed(state, 'waiting')
