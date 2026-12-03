// Who is "me", and which records may this person see in the interface?
//
// With real accounts the profile has an id (the account id) and every parcel
// and trip carries the id of its owner (senderId, carrierId), so two accounts
// that share a display name are never mixed up. In the demo the people are
// fictional and have no id, so the name and role are used, as before.
//
// This only decides what the interface SHOWS. What the database allows is
// decided by its own rules (database/*.sql), which are wider: see
// docs/design/pr3/live-access-notes.md.

export const isSenderOf = (profile, shipment) => Boolean(profile && shipment)
  && profile.role === 'sender'
  && (profile.id ? shipment.senderId === profile.id : shipment.senderName === profile.name)

export const isCarrierOf = (profile, journey) => Boolean(profile && journey)
  && profile.role === 'carrier'
  && (profile.id ? journey.carrierId === profile.id : journey.carrierName === profile.name)

// A carrier does not see the sender's name on an offer the carrier made
// until the sender accepts it. A request the sender sent shows the name: the
// sender chose that carrier. Creating a delivery does not mean the sender
// accepted, and the data does not yet record who started it, so the offer is
// recognised by "the carrier has accepted, the sender has not". (A carrier who
// accepts a sender's request first is hidden the same way until the sender
// accepts; the safe side. Phase C can store the starter.) The admin and the
// sender always see the name.
export const hidesSenderName = (profile, delivery) => Boolean(profile) && Boolean(delivery)
  && profile.role === 'carrier' && !profile.isAdmin
  && !delivery.senderAccepted && Boolean(delivery.carrierAccepted)
export const SENDER_HIDDEN = 'the sender'

// Is this person the sender or the carrier of the delivery?
export function takesPartIn(profile, delivery, state) {
  const shipment = state.shipments.find((s) => s.id === delivery.shipmentId)
  const journey = state.journeys.find((j) => j.id === delivery.journeyId)
  return isSenderOf(profile, shipment) || isCarrierOf(profile, journey)
}

// The demo (setProfile exists) and the admin see every record. A real
// account that is not the admin sees only the records it takes part in.
export const seesEverything = (profile, setProfile) => Boolean(setProfile) || Boolean(profile?.isAdmin)

// The deliveries this person may see, in the order they are stored.
export function visibleDeliveries(state, profile, setProfile) {
  if (seesEverything(profile, setProfile)) return state.deliveries
  return state.deliveries.filter((d) => takesPartIn(profile, d, state))
}

// The parcels this person may see: their own, plus those on a visible delivery.
export function visibleShipments(state, profile, setProfile) {
  if (seesEverything(profile, setProfile)) return state.shipments
  const onDelivery = new Set(visibleDeliveries(state, profile, setProfile).map((d) => d.shipmentId))
  return state.shipments.filter((s) => isSenderOf(profile, s) || onDelivery.has(s.id))
}

// The newest deliveries this person may see. The filter comes first, then the
// newest are taken, so an older delivery of theirs is never pushed out by
// other people's newer ones.
export function recentDeliveries(state, profile, setProfile, count = 4) {
  return [...visibleDeliveries(state, profile, setProfile)].reverse().slice(0, count)
}

// The Delivery page's list and selection, newest first: the deliveries this
// person may see, which of them are theirs, and the one to show. The address
// bar id is used only if it is on the list; otherwise their newest, otherwise
// the newest they may see (none at all gives an empty page).
export function deliveryChoices(state, profile, setProfile, id) {
  const deliveries = [...visibleDeliveries(state, profile, setProfile)].reverse()
  const mine = deliveries.filter((d) => takesPartIn(profile, d, state))
  const others = deliveries.filter((d) => !takesPartIn(profile, d, state))
  const delivery = deliveries.find((d) => d.id === id) || mine[0] || deliveries[0]
  return { deliveries, mine, others, delivery }
}
