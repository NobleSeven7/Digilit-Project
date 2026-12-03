// Who sees which records in the interface (src/lib/access.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { isSenderOf, isCarrierOf, visibleDeliveries, visibleShipments, recentDeliveries } from '../../src/lib/access.js'
import { fromRow, toRow } from '../../src/lib/serverRows.js'
import { waitingOnYou } from '../../src/lib/delivery.js'
import { DELIVERY } from '../../src/data/constants.js'

// Two sender accounts share the display name "Sara Khan"; two carriers too.
const sara1 = { id: 'u-sara-1', name: 'Sara Khan', role: 'sender' }
const sara2 = { id: 'u-sara-2', name: 'Sara Khan', role: 'sender' }
const newSender = { id: 'u-new', name: 'New Sender', role: 'sender' }
const carrier1 = { id: 'u-car-1', name: 'Bilal', role: 'carrier' }
const carrier2 = { id: 'u-car-2', name: 'Bilal', role: 'carrier' }
const admin = { id: 'u-admin', name: 'Ahmad', role: 'sender', isAdmin: true }

const shipment = (id, senderId) => ({ id, senderId, senderName: 'Sara Khan', origin: 'Lahore', destination: 'Multan', weightKg: 2 })
const journey = (id, carrierId) => ({ id, carrierId, carrierName: 'Bilal', origin: 'Lahore', destination: 'Multan' })
const delivery = (id, shipmentId, journeyId, status = DELIVERY.DELIVERED) => ({ id, shipmentId, journeyId, status, price: 400 })

// d1 is the oldest and belongs to sara1/carrier1; d2..d6 (newer) belong to sara2/carrier2.
const state = {
  shipments: [shipment('s1', 'u-sara-1'), shipment('s2', 'u-sara-2')],
  journeys: [journey('j1', 'u-car-1'), journey('j2', 'u-car-2')],
  deliveries: [
    delivery('d1', 's1', 'j1'),
    ...['d2', 'd3', 'd4', 'd5', 'd6'].map((id) => delivery(id, 's2', 'j2')),
  ],
}
const live = null // setProfile is null with real accounts
const demo = () => {} // the demo has setProfile

test('two accounts with the same display name are not mixed up', () => {
  assert.equal(isSenderOf(sara1, state.shipments[0]), true)
  assert.equal(isSenderOf(sara1, state.shipments[1]), false)
  assert.equal(isSenderOf(sara2, state.shipments[0]), false)
  assert.equal(isCarrierOf(carrier1, state.journeys[1]), false)
  assert.deepEqual(visibleDeliveries(state, sara1, live).map((d) => d.id), ['d1'])
  assert.deepEqual(visibleDeliveries(state, sara2, live).map((d) => d.id), ['d2', 'd3', 'd4', 'd5', 'd6'])
  assert.deepEqual(visibleShipments(state, sara1, live).map((s) => s.id), ['s1'])
})

test('an account with no deliveries sees none and has nothing waiting', () => {
  assert.deepEqual(visibleDeliveries(state, newSender, live), [])
  assert.deepEqual(recentDeliveries(state, newSender, live), [])
  assert.deepEqual(visibleShipments(state, newSender, live), [])
  assert.equal(waitingOnYou(state, newSender), false)
})

test('an older delivery of the person is not pushed out by other people\'s newer ones', () => {
  // d1 is older than the four newest overall (d3..d6), but it is sara1's only delivery.
  assert.deepEqual(recentDeliveries(state, sara1, live, 4).map((d) => d.id), ['d1'])
  assert.deepEqual(recentDeliveries(state, carrier2, live, 4).map((d) => d.id), ['d6', 'd5', 'd4', 'd3'])
  assert.deepEqual(recentDeliveries(state, carrier1, live, 4).map((d) => d.id), ['d1'])
})

test('the admin and the demo see every delivery', () => {
  assert.equal(visibleDeliveries(state, admin, live).length, 6)
  assert.equal(visibleShipments(state, admin, live).length, 2)
  assert.equal(visibleDeliveries(state, { role: 'sender', name: 'Sara Khan' }, demo).length, 6)
  assert.deepEqual(recentDeliveries(state, admin, live, 4).map((d) => d.id), ['d6', 'd5', 'd4', 'd3'])
})

test('the demo still tells people apart by name and role', () => {
  const ayesha = { role: 'sender', name: 'Ayesha Khan' }
  assert.equal(isSenderOf(ayesha, { senderName: 'Ayesha Khan' }), true)
  assert.equal(isSenderOf(ayesha, { senderName: 'Someone Else' }), false)
  assert.equal(isCarrierOf(ayesha, { carrierName: 'Ayesha Khan' }), false)
})

test('the owner id is read from the database row and never written back', () => {
  const shipmentRecord = fromRow('shipments', { id: 's9', sender_id: 'u-sara-1', sender_name: 'Sara Khan' })
  assert.equal(shipmentRecord.senderId, 'u-sara-1')
  assert.equal(fromRow('journeys', { id: 'j9', carrier_id: 'u-car-1' }).carrierId, 'u-car-1')
  const row = toRow('shipments', shipmentRecord)
  assert.equal('sender_id' in row, false)
  assert.equal('senderId' in row.extra, false)
})

import { deliveryChoices } from '../../src/lib/access.js'

test('Delivery page: picker, direct link and fallback use the same visible list', () => {
  // sara1 opens a link to someone else's delivery (d3): it is ignored, her own d1 is shown.
  const viaLink = deliveryChoices(state, sara1, live, 'd3')
  assert.deepEqual(viaLink.deliveries.map((d) => d.id), ['d1'])
  assert.equal(viaLink.delivery.id, 'd1')
  assert.deepEqual(viaLink.others, [])
  // Her own link works.
  assert.equal(deliveryChoices(state, sara1, live, 'd1').delivery.id, 'd1')
  // A sender with no deliveries gets nothing to show (the page's empty state), even for a real id.
  const none = deliveryChoices(state, newSender, live, 'd3')
  assert.equal(none.delivery, undefined)
  assert.deepEqual(none.deliveries, [])
  // The admin and the demo can open any delivery, and their own come first in the picker.
  assert.equal(deliveryChoices(state, admin, live, 'd3').delivery.id, 'd3')
  const demoView = deliveryChoices(state, { role: 'sender', name: 'Sara Khan' }, demo, 'd3')
  assert.equal(demoView.delivery.id, 'd3')
  assert.equal(demoView.deliveries.length, 6)
})

// ---- Summaries (src/lib/summaries.js): the app's own working of the database numbers ----
import {
  tripSpaceFrom, tripSpaceFromRows, waitingParcelsFrom, waitingFromRows,
  carrierRatingsFrom, carrierRatingsFromRows, dashboardTotalsFrom, totalsFromJson,
} from '../../src/lib/summaries.js'
import { bookedKg, withSpaceLeft } from '../../src/lib/matching.js'
import { ratingForCarrier } from '../../src/lib/ratings.js'

const sShip = (id, kg, status, extra = {}) => ({ id, senderName: 'S', origin: 'A', destination: 'B', weightKg: kg, itemType: 'Small parcel', deadline: '2099-01-01T08:00', status, rejectedJourneyIds: [], ...extra })
const sState = {
  journeys: [
    { id: 'j1', carrierId: 'c1', carrierName: 'C1', spareKg: 10, status: 'Open' },
    { id: 'j2', carrierId: 'c2', carrierName: 'C2', spareKg: 20, status: 'Open' },
  ],
  shipments: [
    sShip('p1', 2.5, 'Delivered', { matchingMs: 2 }), sShip('p2', 15, 'Delivered', { matchingMs: 4 }),
    sShip('p3', 4, 'Matched'), sShip('p4', 1, 'Carriers found', { rejectedJourneyIds: ['j1', 'j2'] }),
    sShip('p5', 1, 'Carriers found', { aiFlag: 'pending' }), sShip('p6', 2, 'Cancelled'),
  ],
  deliveries: [
    { id: 'd1', shipmentId: 'p1', journeyId: 'j1', price: 350, status: 'Delivered' },
    { id: 'd2', shipmentId: 'p2', journeyId: 'j2', price: 1100, status: 'Delivered' },
    { id: 'd3', shipmentId: 'p3', journeyId: 'j1', price: 440, status: 'Awaiting pickup' },
    { id: 'd4', shipmentId: 'p6', journeyId: 'j1', price: 320, status: 'Cancelled' },
    { id: 'd5', shipmentId: 'p6', journeyId: 'j2', price: 320, status: 'Awaiting acceptance' },
  ],
  ratings: [
    { deliveryId: 'd1', raterRole: 'sender', ratedName: 'C1', stars: 5 },
    { deliveryId: 'd2', raterRole: 'sender', ratedName: 'C2', stars: 4 },
    { deliveryId: 'd2', raterRole: 'carrier', ratedName: 'S', stars: 1 },
  ],
}

test('booked space counts only deliveries that hold room', () => {
  assert.deepEqual(tripSpaceFrom(sState), { j1: 6.5, j2: 15 })
})

test('the app and the database summary give the same booked kg for a trip (and leave one parcel out)', () => {
  const live = { ...sState, summaries: { tripSpace: tripSpaceFromRows([{ journey_id: 'j1', booked_kg: '6.5' }, { journey_id: 'j2', booked_kg: 15 }]) } }
  for (const except of [null, 'p1', 'p3']) {
    for (const j of sState.journeys) assert.equal(bookedKg(j, live, except), bookedKg(j, sState, except), `${j.id} except ${except}`)
  }
  assert.deepEqual(withSpaceLeft(live, 'p3').map((j) => j.spareKg), withSpaceLeft(sState, 'p3').map((j) => j.spareKg))
})

test('the savings percentage is the saving over delivered deliveries only, never below 0', () => {
  const t = dashboardTotalsFrom(sState)
  assert.equal(t.delivered, 2)
  assert.equal(t.costSaved, 650)                     // (1000 - 350) + max(0, 1000 - 1100)
  assert.equal(t.savedPercent, 33)                   // 650 / (2 x 1000) = 32.5 %, a half rounds up
  assert.equal(t.matches, 4)                         // the cancelled one is not a match
  assert.equal(t.timed, 2)
  assert.equal(t.avgMatchingMs, 3)
  assert.equal(t.utilisationCount, 4)
  assert.deepEqual(t.byStatus, { Delivered: 2, Matched: 1, 'Carriers found': 2, Cancelled: 1 })
})

test('with no data every total is zero or empty, never NaN', () => {
  const t = dashboardTotalsFrom({ journeys: [], shipments: [], deliveries: [], ratings: [] })
  assert.deepEqual(t, { shipments: 0, byStatus: {}, matches: 0, delivered: 0, costSaved: 0, savedPercent: 0,
    timed: 0, avgMatchingMs: null, avgUtilisationPct: null, utilisationCount: 0 })
})

test('the database JSON turns into the same shape as the app\'s own totals', () => {
  const json = { shipments: 6, by_status: { Delivered: 2 }, matches: 4, delivered: 2, cost_saved: 650, saved_percent: 33,
    timed: 2, avg_matching_ms: '3', avg_utilisation_pct: null, utilisation_count: 4 }
  assert.deepEqual(totalsFromJson(json), { shipments: 6, byStatus: { Delivered: 2 }, matches: 4, delivered: 2, costSaved: 650,
    savedPercent: 33, timed: 2, avgMatchingMs: 3, avgUtilisationPct: null, utilisationCount: 4 })
})

test('waiting parcels: only the needed fields, own declined trips only, pending item check hidden', () => {
  const list = waitingParcelsFrom(sState, { id: 'c1', role: 'carrier', name: 'C1' })
  assert.deepEqual(list.map((p) => p.id), ['p4'])
  assert.deepEqual(Object.keys(list[0]).sort(), ['deadline', 'destination', 'fee', 'id', 'itemType', 'origin', 'rejectedJourneyIds', 'status', 'weightKg'])
  assert.deepEqual(list[0].rejectedJourneyIds, ['j1'])   // c1's own trip only, not c2's j2
  assert.equal(list[0].fee, 260)                          // 200 + 60 x 1
  assert.equal('senderName' in list[0], false)
  assert.deepEqual(waitingFromRows([{ id: 'p4', origin: 'A', destination: 'B', weight_kg: '1', item_type: 'Small parcel',
    deadline: 'x', status: 'Carriers found', declined_trip_ids: ['j1'], fee: '260' }])[0].fee, 260)
})

test('carrier ratings: per carrier account, only what senders left, one decimal', () => {
  assert.deepEqual(carrierRatingsFrom(sState), { c1: { average: 5, count: 1 }, c2: { average: 4, count: 1 } })
  assert.deepEqual(carrierRatingsFromRows([{ carrier_id: 'c1', average: '4.3', n: '3' }]), { c1: { average: 4.3, count: 3 } })
  // A card uses the database's answer; a carrier with no rating shows none.
  const live = { ...sState, summaries: { carrierRatings: carrierRatingsFromRows([{ carrier_id: 'c1', average: 5, n: 1 }]) } }
  assert.deepEqual(ratingForCarrier(sState.journeys[0], live, true), { average: 5, count: 1 })
  assert.deepEqual(ratingForCarrier(sState.journeys[1], live, true), { average: null, count: 0 })
  // Without the database's answer the card works it out and gets the same.
  assert.deepEqual(ratingForCarrier(sState.journeys[0], sState, true), { average: 5, count: 1 })
})

// ---- Asking the database, and falling back when it cannot answer ----
import { loadSummaries, notInstalled } from '../../src/lib/summaryCalls.js'

test('all four summaries load when the functions exist', async () => {
  notInstalled.clear()
  const answers = {
    trip_space: [{ journey_id: 'j1', booked_kg: 2 }], waiting_parcels: [],
    carrier_ratings: [{ carrier_id: 'c1', average: 4, n: 2 }],
    dashboard_totals: { shipments: 1, by_status: {}, matches: 0, delivered: 0, cost_saved: 0, saved_percent: 0, timed: 0, avg_matching_ms: null, avg_utilisation_pct: null, utilisation_count: 0 },
  }
  const fake = { rpc: async (name) => ({ data: answers[name], error: null }) }
  const s = await loadSummaries(fake)
  assert.deepEqual(s.tripSpace, { j1: 2 })
  assert.deepEqual(s.waiting, [])
  assert.deepEqual(s.carrierRatings, { c1: { average: 4, count: 2 } })
  assert.equal(s.totals.shipments, 1)
})

test('a missing function gives null (the app falls back) and is not asked again', async () => {
  notInstalled.clear()
  let calls = 0
  const fake = { rpc: async () => { calls += 1; return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } } }
  assert.deepEqual(await loadSummaries(fake), { tripSpace: null, waiting: null, carrierRatings: null, totals: null })
  assert.equal(calls, 4)
  await loadSummaries(fake)
  assert.equal(calls, 4, 'not asked again')
  notInstalled.clear()
})

test('a failed call or a thrown error also gives null, without hiding the other summaries', async () => {
  notInstalled.clear()
  const fake = { rpc: async (name) => {
    if (name === 'trip_space') throw new Error('network down')
    if (name === 'waiting_parcels') return { data: null, error: { code: '500', message: 'oops' } }
    return { data: name === 'carrier_ratings' ? [] : null, error: null }
  } }
  const s = await loadSummaries(fake)
  assert.equal(s.tripSpace, null)
  assert.equal(s.waiting, null)
  assert.deepEqual(s.carrierRatings, {})
  assert.equal(s.totals, null)
  assert.equal(notInstalled.size, 0, 'a failed call is retried next time')
})
