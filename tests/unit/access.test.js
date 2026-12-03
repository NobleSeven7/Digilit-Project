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
