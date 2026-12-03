// Tests for star ratings (src/lib/ratings.js).   npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ratingOf, ratingBy, ratingText } from '../../src/lib/ratings.js'

const ratings = [
  { deliveryId: 'd-1', raterRole: 'sender', ratedName: 'Bilal Ahmed', stars: 5 },
  { deliveryId: 'd-2', raterRole: 'sender', ratedName: 'Bilal Ahmed', stars: 4 },
  { deliveryId: 'd-2', raterRole: 'carrier', ratedName: 'Ayesha Khan', stars: 3 },
]

test('a person\'s average is rounded to one decimal place', () => {
  assert.deepEqual(ratingOf('Bilal Ahmed', ratings), { average: 4.5, count: 2 })
  assert.equal(ratingText(ratingOf('Bilal Ahmed', ratings)), '4.5 from 2 ratings')
})

test('nobody rated yet says so', () => {
  assert.deepEqual(ratingOf('Sana Malik', ratings), { average: null, count: 0 })
  assert.equal(ratingText(ratingOf('Sana Malik', ratings)), 'No ratings yet')
  assert.equal(ratingText(ratingOf('Ayesha Khan', ratings)), '3 from 1 rating')
})

test('the rating one side left on one delivery', () => {
  assert.equal(ratingBy(ratings, 'd-2', 'carrier').stars, 3)
  assert.equal(ratingBy(ratings, 'd-1', 'carrier'), undefined)
})

// ---- "Your rating" on History: ratings received on the account's own deliveries ----
import { ratingReceived } from '../../src/lib/ratings.js'

const sara1 = { id: 'u-sara-1', name: 'Sara Khan', role: 'sender' }
const sara2 = { id: 'u-sara-2', name: 'Sara Khan', role: 'sender' } // same display name
const bilal = { id: 'u-bil', name: 'Bilal', role: 'carrier' }
const unrated = { id: 'u-new', name: 'Sara Khan', role: 'sender' } // same name, no deliveries
const rstate = {
  shipments: [
    { id: 's1', senderId: 'u-sara-1', senderName: 'Sara Khan' },
    { id: 's2', senderId: 'u-sara-2', senderName: 'Sara Khan' },
  ],
  journeys: [{ id: 'j1', carrierId: 'u-bil', carrierName: 'Bilal' }],
  deliveries: [
    { id: 'd1', shipmentId: 's1', journeyId: 'j1' },
    { id: 'd2', shipmentId: 's2', journeyId: 'j1' },
  ],
  ratings: [
    // The carrier rates each sender. The stored name is the same for both accounts.
    { deliveryId: 'd1', raterRole: 'carrier', ratedName: 'Sara Khan', stars: 5 },
    { deliveryId: 'd2', raterRole: 'carrier', ratedName: 'Sara Khan', stars: 2 },
    // The senders rate the carrier.
    { deliveryId: 'd1', raterRole: 'sender', ratedName: 'Bilal', stars: 4 },
    { deliveryId: 'd2', raterRole: 'sender', ratedName: 'Bilal', stars: 3 },
  ],
}

test('two same-name accounts each get only their own ratings', () => {
  assert.deepEqual(ratingReceived(sara1, rstate), { average: 5, count: 1 })
  assert.deepEqual(ratingReceived(sara2, rstate), { average: 2, count: 1 })
})

test('a carrier receives what senders left, not what they gave themselves', () => {
  assert.deepEqual(ratingReceived(bilal, rstate), { average: 3.5, count: 2 })
})

test('a rating still counts after a display-name change', () => {
  const renamed = { ...sara1, name: 'Sara K.' }
  assert.deepEqual(ratingReceived(renamed, rstate), { average: 5, count: 1 })
})

test('an unrated account, even one sharing a name, shows no ratings yet', () => {
  const result = ratingReceived(unrated, rstate)
  assert.deepEqual(result, { average: null, count: 0 })
  assert.equal(ratingText(result), 'No ratings yet')
  // A delivery with no rating yet also counts as none.
  assert.deepEqual(ratingReceived(sara1, { ...rstate, ratings: [] }), { average: null, count: 0 })
})

test('in the demo (no ids) the name and role still find the right ratings', () => {
  const ayesha = { role: 'sender', name: 'Ayesha Khan' }
  const demo = {
    shipments: [{ id: 's1', senderName: 'Ayesha Khan' }],
    journeys: [{ id: 'j1', carrierName: 'Bilal' }],
    deliveries: [{ id: 'd1', shipmentId: 's1', journeyId: 'j1' }],
    ratings: [{ deliveryId: 'd1', raterRole: 'carrier', ratedName: 'Ayesha Khan', stars: 4 }],
  }
  assert.deepEqual(ratingReceived(ayesha, demo), { average: 4, count: 1 })
})

// ---- Carrier cards on Matches ----
import { ratingForCarrier } from '../../src/lib/ratings.js'

const cstate = {
  shipments: [
    { id: 's1', senderId: 'u-a', senderName: 'Ayesha' },
    { id: 's2', senderId: 'u-b', senderName: 'Bina' },
  ],
  // Two different carrier accounts both called "Bilal", and one trip with no carrier id.
  journeys: [
    { id: 'j1', carrierId: 'u-bil-1', carrierName: 'Bilal' },
    { id: 'j2', carrierId: 'u-bil-2', carrierName: 'Bilal' },
    { id: 'j3', carrierId: null, carrierName: 'Bilal' },
  ],
  deliveries: [
    { id: 'd1', shipmentId: 's1', journeyId: 'j1' },
    { id: 'd2', shipmentId: 's2', journeyId: 'j2' },
  ],
  ratings: [
    { deliveryId: 'd1', raterRole: 'sender', ratedName: 'Bilal', stars: 5 },
    { deliveryId: 'd2', raterRole: 'sender', ratedName: 'Bilal', stars: 2 },
    { deliveryId: 'd1', raterRole: 'carrier', ratedName: 'Ayesha', stars: 1 }, // a rating of the sender
  ],
}
const bil1 = { id: 'u-bil-1', name: 'Bilal', role: 'carrier' }
const bil2 = { id: 'u-bil-2', name: 'Bilal', role: 'carrier' }

test('two same-name carriers each get their own rating on a Matches card', () => {
  assert.deepEqual(ratingForCarrier(cstate.journeys[0], cstate, true), { average: 5, count: 1 })
  assert.deepEqual(ratingForCarrier(cstate.journeys[1], cstate, true), { average: 2, count: 1 })
})

test('the card shows the same rating the carrier sees in History', () => {
  assert.deepEqual(ratingForCarrier(cstate.journeys[0], cstate, true), ratingReceived(bil1, cstate))
  assert.deepEqual(ratingForCarrier(cstate.journeys[1], cstate, true), ratingReceived(bil2, cstate))
})

test('a live trip without a carrier id shows no ratings, not a same-name carrier\'s', () => {
  const none = ratingForCarrier(cstate.journeys[2], cstate, true)
  assert.deepEqual(none, { average: null, count: 0 })
  assert.equal(ratingText(none), 'No ratings yet')
})

test('in the demo the card still uses the fictional name', () => {
  assert.deepEqual(ratingForCarrier({ carrierName: 'Bilal' }, cstate, false), { average: 3.5, count: 2 })
})
