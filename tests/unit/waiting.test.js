// Tests for the red dot on the Delivery tab (waitingOnYou in src/lib/delivery.js).   npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DELIVERY } from '../../src/data/constants.js'
import { waitingOnYou } from '../../src/lib/delivery.js'

const ayesha = { role: 'sender', name: 'Ayesha Khan' }
const bilal = { role: 'carrier', name: 'Bilal Ahmed' }
const stateWith = (delivery) => ({
  shipments: [{ id: 's-1', senderName: 'Ayesha Khan' }],
  journeys: [{ id: 'j-1', carrierName: 'Bilal Ahmed' }],
  deliveries: [{ id: 'd-1', shipmentId: 's-1', journeyId: 'j-1', senderAccepted: false, carrierAccepted: false, ...delivery }],
})

test('a match waits on whoever has not accepted yet', () => {
  const state = stateWith({ status: DELIVERY.AWAITING_ACCEPT, carrierAccepted: true })
  assert.equal(waitingOnYou(state, ayesha), true)
  assert.equal(waitingOnYou(state, bilal), false)
})

test('codes wait on the carrier, not the sender', () => {
  for (const status of [DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT]) {
    assert.equal(waitingOnYou(stateWith({ status }), bilal), true)
    assert.equal(waitingOnYou(stateWith({ status }), ayesha), false)
  }
})

test('finished deliveries, other people and nobody signed in show no dot', () => {
  assert.equal(waitingOnYou(stateWith({ status: DELIVERY.DELIVERED }), bilal), false)
  assert.equal(waitingOnYou(stateWith({ status: DELIVERY.AWAITING_ACCEPT }), { role: 'sender', name: 'Sana Malik' }), false)
  assert.equal(waitingOnYou(stateWith({ status: DELIVERY.AWAITING_ACCEPT }), null), false)
})
