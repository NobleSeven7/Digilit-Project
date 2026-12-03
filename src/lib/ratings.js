// Star ratings left after a delivery. The sender rates the carrier and the
// carrier rates the sender, once each, 1 to 5 stars.
// No network here, so the unit tests can check it.
import { takesPartIn } from './access.js'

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

// The rating one person left on one delivery, or undefined.
export const ratingBy = (ratings, deliveryId, raterRole) =>
  (ratings || []).find((r) => r.deliveryId === deliveryId && r.raterRole === raterRole)

// "4.5 from 2 ratings" / "5 from 1 rating"
export function ratingText({ average, count }) {
  if (count === 0) return 'No ratings yet'
  return `${average} from ${count} ${count === 1 ? 'rating' : 'ratings'}`
}
