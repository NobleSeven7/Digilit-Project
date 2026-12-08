// Pricing model: PKR 200 base fee + a fee per kg that depends on how far the
// parcel travels. The trip time between the two cities (tripHours) picks one
// of three bands (see PRICE_BANDS in constants.js).
import { BASE_FEE, PRICE_BANDS, tripHours } from '../data/constants.js'

// The band for a route. Under 3 h = short, 3 to 8 h = medium, over 8 h = long.
// A pair with no known trip time counts as medium.
export function priceBand(origin, destination) {
  const hours = tripHours(origin, destination)
  if (hours > 0 && hours < 3) return PRICE_BANDS.short
  if (hours > 8) return PRICE_BANDS.long
  return PRICE_BANDS.medium
}

// The fee per kg for a route.
export function feePerKg(origin, destination) {
  return priceBand(origin, destination).perKg
}

// Example: 5 kg Islamabad -> Lahore (medium) = 200 + (5 x 90) = PKR 650
export function calculatePrice(weightKg, origin, destination) {
  return BASE_FEE + weightKg * feePerKg(origin, destination)
}

// Our estimate of a courier quote for a 5 kg parcel on this route.
export function courierFee(origin, destination) {
  return priceBand(origin, destination).courier
}

// Money saved compared with the courier estimate for the route (never below 0).
export function calculateSaving(weightKg, origin, destination) {
  return Math.max(0, courierFee(origin, destination) - calculatePrice(weightKg, origin, destination))
}

// Saving % = [(Courier Fee - Platform Fee) / Courier Fee] x 100
export function savingPercent(weightKg, origin, destination) {
  return Math.round((calculateSaving(weightKg, origin, destination) / courierFee(origin, destination)) * 100)
}
