// Star ratings left after a delivery. The sender rates the carrier and the
// carrier rates the sender, once each, 1 to 5 stars.
// No network here, so the unit tests can check it.
import { takesPartIn } from './access.js'
import { ratingsUnavailable } from './availability.js'

// A person's average and how many ratings it is based on, e.g.
// { average: 4.5, count: 2 }, or { average: null, count: 0 } for nobody yet.
export function ratingOf(name, ratings) {
  return averageOf((ratings || []).filter((r) => r.ratedName === name))
}

function averageOf(theirs) {
  if (theirs.length === 0) return { average: null, count: 0 }
  const total = theirs.reduce((sum, r) => sum + r.stars, 0)
  // One decimal place, like most rating sites ("4.7").
  return { average: Math.round((total / theirs.length) * 10) / 10, count: theirs.length }
}

// Average and count of the ratings an account has RECEIVED. They are found
// through the deliveries the account takes part in (by delivery id and account
// id, not by display name): a sender receives the ratings carriers left, a
// carrier receives the ratings senders left. So two people who share a name,
// or someone who changes their name, are never mixed up.
export function ratingReceived(profile, state) {
  const mine = new Set(state.deliveries.filter((d) => takesPartIn(profile, d, state)).map((d) => d.id))
  const fromOtherSide = (state.ratings || [])
    .filter((r) => mine.has(r.deliveryId) && r.raterRole !== profile.role)
  return averageOf(fromOtherSide)
}

// The rating shown on a carrier's card (Matches). With real accounts (live)
// it is the ratings senders left on deliveries of that carrier's account, found
// by the carrier's account id, so it equals what that carrier sees in History.
// A live trip with no carrier id shows no ratings rather than borrowing a
// same-name carrier's score. In the demo the people have no ids, so the
// fictional name is used, as before.
export function ratingForCarrier(journey, state, live) {
  if (!live) return ratingOf(journey.carrierName, state.ratings)
  if (!journey.carrierId) return averageOf([])
  // The database already worked out each carrier's average (carrier_ratings).
  // If that call failed, say so: "No ratings yet" would be a false global answer.
  if (ratingsUnavailable(state)) return { average: null, count: 0, unavailable: true }
  const fromDatabase = state.summaries?.carrierRatings
  if (fromDatabase) return fromDatabase[journey.carrierId] || averageOf([])
  const onTheirs = new Set(state.deliveries.filter((d) => {
    const j = state.journeys.find((x) => x.id === d.journeyId)
    return j?.carrierId === journey.carrierId
  }).map((d) => d.id))
  return averageOf((state.ratings || []).filter((r) => onTheirs.has(r.deliveryId) && r.raterRole === 'sender'))
}

// The rating one person left on one delivery, or undefined.
export const ratingBy = (ratings, deliveryId, raterRole) =>
  (ratings || []).find((r) => r.deliveryId === deliveryId && r.raterRole === raterRole)

// "4.5 from 2 ratings" / "5 from 1 rating"
export function ratingText({ average, count, unavailable }) {
  if (unavailable) return 'Rating unavailable'
  if (count === 0) return 'No ratings yet'
  return `${average} from ${count} ${count === 1 ? 'rating' : 'ratings'}`
}
