// Creating a delivery: the record that links one shipment to one journey.
// Used when a sender requests a carrier (Matches page) and when a carrier
// offers to carry a parcel (Carry page). Either way, BOTH people must accept
// before any money moves; "acceptedBy" records who has already said yes.
import { DELIVERY, ESCROW, STATUS } from '../data/constants.js'
import { calculatePrice } from './pricing.js'
import { makeId } from './format.js'
import { isSenderOf, isCarrierOf } from './access.js'

// Returns the new app data with the delivery added, plus the delivery itself.
export function startDelivery(state, shipment, journey, acceptedBy = null) {
  const delivery = {
    id: makeId('d'),
    shipmentId: shipment.id,
    journeyId: journey.id,
    price: calculatePrice(shipment.weightKg, shipment.origin, shipment.destination),
    senderAccepted: acceptedBy === 'sender',
    carrierAccepted: acceptedBy === 'carrier',
    pickupOtp: null,
    deliveryOtp: null,
    wrongAttempts: 0, // wrong delivery codes
    wrongPickupAttempts: 0,
    status: DELIVERY.AWAITING_ACCEPT,
    escrow: ESCROW.NONE,
    createdAt: new Date().toISOString(),
    deliveredAt: null,
  }
  const newState = {
    ...state,
    deliveries: [...state.deliveries, delivery],
    shipments: state.shipments.map((s) =>
      (s.id === shipment.id ? { ...s, status: STATUS.MATCHED } : s)),
  }
  return { newState, delivery }
}

// Idea 22: is any delivery waiting on the signed-in person? True when they
// still have to accept, or (as the carrier) still have to type the pickup or
// delivery code. The red dot on the Delivery tab reads this.
export function waitingOnYou(state, profile) {
  if (!profile) return false
  return state.deliveries.some((d) => {
    const shipment = state.shipments.find((s) => s.id === d.shipmentId)
    const journey = state.journeys.find((j) => j.id === d.journeyId)
    if (!shipment || !journey) return false
    const isSender = isSenderOf(profile, shipment)
    const isCarrier = isCarrierOf(profile, journey)
    if (d.status === DELIVERY.AWAITING_ACCEPT) return (isSender && !d.senderAccepted) || (isCarrier && !d.carrierAccepted)
    if (d.status === DELIVERY.AWAITING_PICKUP || d.status === DELIVERY.IN_TRANSIT) return isCarrier
    return false
  })
}
