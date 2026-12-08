// Small summaries of everyone's records, with no names in them.
//
// The shared database offers four read-only functions for these numbers
// (database/08-read-functions.sql): trip_space, waiting_parcels,
// carrier_ratings and dashboard_totals. This file does two jobs:
//   1. The "From" functions work the same numbers out from the records in the
//      app. The demo uses them (it has no database), and a live copy uses
//      them if the database functions are not installed yet.
//   2. The "FromRows" functions turn the database's answer into the same shape.
// The unit tests and the local database tests check that both give the same
// result on the same data. No network here.
import { DELIVERY, STATUS } from '../data/constants.js'
import { calculatePrice, courierFee } from './pricing.js'
import { isCarrierOf } from './access.js'

// A delivery holds room on a trip once both people have accepted, until it is
// delivered; a disputed one keeps its room. (Same list as src/lib/matching.js.)
export const HOLDS_SPACE = [DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT, DELIVERY.DELIVERED, DELIVERY.DISPUTED]
// Parcels still looking for a carrier.
export const WAITING_STATUSES = [STATUS.FOUND, STATUS.RETRYING, STATUS.FLAGGED]
// A "match" is a request that was not declined or cancelled.
const NOT_A_MATCH = [DELIVERY.DECLINED, DELIVERY.CANCELLED]

const num = (value) => (value == null ? value : Number(value))

// ---- C1: kilograms booked per trip ---------------------------------------
// { journeyId: kg }; a trip with nothing booked is left out.
export function tripSpaceFrom(state) {
  const booked = {}
  for (const d of state.deliveries) {
    if (!HOLDS_SPACE.includes(d.status)) continue
    const shipment = state.shipments.find((s) => s.id === d.shipmentId)
    if (!shipment) continue
    booked[d.journeyId] = (booked[d.journeyId] || 0) + Number(shipment.weightKg)
  }
  return booked
}
export function tripSpaceFromRows(rows) {
  return Object.fromEntries((rows || []).map((r) => [r.journey_id, num(r.booked_kg)]))
}

// ---- C2: parcels still waiting for a carrier, only what the rules need -----
// No sender name or id, no item-check text, no timings. rejectedJourneyIds
// lists only the asking carrier's own trips that were declined.
export function waitingParcelsFrom(state, profile) {
  const ownTripIds = new Set(state.journeys.filter((j) => isCarrierOf(profile, j)).map((j) => j.id))
  return state.shipments
    .filter((s) => WAITING_STATUSES.includes(s.status) && s.aiFlag !== 'pending')
    .map((s) => ({
      id: s.id, origin: s.origin, destination: s.destination, weightKg: Number(s.weightKg),
      itemType: s.itemType, deadline: s.deadline, status: s.status,
      rejectedJourneyIds: (s.rejectedJourneyIds || []).filter((id) => ownTripIds.has(id)),
      fee: calculatePrice(Number(s.weightKg), s.origin, s.destination),
    }))
}
export function waitingFromRows(rows) {
  return (rows || []).map((r) => ({
    id: r.id, origin: r.origin, destination: r.destination, weightKg: num(r.weight_kg),
    itemType: r.item_type, deadline: r.deadline, status: r.status,
    rejectedJourneyIds: r.declined_trip_ids || [], fee: num(r.fee),
  }))
}

// ---- C3: carrier rating per carrier account ---------------------------------
// { carrierId: { average, count } } from the ratings senders left, found
// through the delivery and its trip. Average has one decimal place.
export function carrierRatingsFrom(state) {
  const total = {}
  for (const r of state.ratings || []) {
    if (r.raterRole !== 'sender') continue
    const d = state.deliveries.find((x) => x.id === r.deliveryId)
    const j = d && state.journeys.find((x) => x.id === d.journeyId)
    if (!j?.carrierId) continue
    const t = total[j.carrierId] || (total[j.carrierId] = { sum: 0, count: 0 })
    t.sum += r.stars
    t.count += 1
  }
  return Object.fromEntries(Object.entries(total).map(([id, t]) =>
    [id, { average: Math.round((t.sum / t.count) * 10) / 10, count: t.count }]))
}
export function carrierRatingsFromRows(rows) {
  return Object.fromEntries((rows || []).map((r) => [r.carrier_id, { average: num(r.average), count: Number(r.n) }]))
}

// ---- C4: the Dashboard totals -------------------------------------------------
// Savings percentage, written out: for each DELIVERED delivery the saving is
// the courier estimate for that route (1,000 / 1,335 / 1,800 by trip time)
// minus the fee, never below 0.
//   costSaved    = sum of those savings
//   savedPercent = costSaved / (sum of the courier estimates) x 100, rounded to a whole
//                  number (a half rounds up); 0 when nothing is delivered.
// Capacity use is, per match, parcel kg / the trip's posted spare kg x 100,
// averaged over all matches; the screen rounds it. Time to show results is
// the average matching time over parcels that have one.
export function dashboardTotalsFrom(state) {
  const matches = state.deliveries.filter((d) => !NOT_A_MATCH.includes(d.status))
  const delivered = state.deliveries.filter((d) => d.status === DELIVERY.DELIVERED)
  const byStatus = {}
  for (const s of state.shipments) byStatus[s.status] = (byStatus[s.status] || 0) + 1
  const timed = state.shipments.filter((s) => s.matchingMs != null)
  const routeOf = (d) => state.shipments.find((s) => s.id === d.shipmentId) || {}
  const courierTotal = delivered.reduce((sum, d) => sum + courierFee(routeOf(d).origin, routeOf(d).destination), 0)
  const costSaved = delivered.reduce((sum, d) => sum + Math.max(0, courierFee(routeOf(d).origin, routeOf(d).destination) - Number(d.price)), 0)
  const use = matches.map((d) => {
    const s = state.shipments.find((x) => x.id === d.shipmentId)
    const j = state.journeys.find((x) => x.id === d.journeyId)
    return (Number(s.weightKg) / Number(j.spareKg)) * 100
  })
  return {
    shipments: state.shipments.length,
    byStatus,
    matches: matches.length,
    delivered: delivered.length,
    costSaved,
    savedPercent: delivered.length ? Math.round((costSaved * 100) / courierTotal) : 0,
    timed: timed.length,
    avgMatchingMs: timed.length ? timed.reduce((sum, s) => sum + Number(s.matchingMs), 0) / timed.length : null,
    avgUtilisationPct: use.length ? use.reduce((a, b) => a + b, 0) / use.length : null,
    utilisationCount: use.length,
  }
}
export function totalsFromJson(json) {
  const t = json || {}
  return {
    shipments: Number(t.shipments), byStatus: t.by_status || {}, matches: Number(t.matches),
    delivered: Number(t.delivered), costSaved: Number(t.cost_saved), savedPercent: Number(t.saved_percent),
    timed: Number(t.timed), avgMatchingMs: num(t.avg_matching_ms),
    avgUtilisationPct: num(t.avg_utilisation_pct), utilisationCount: Number(t.utilisation_count),
  }
}
