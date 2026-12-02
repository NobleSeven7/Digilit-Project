// Tests for the "next trip" chips on the Home map (idea 45).   npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextTripLabel, nextTrips } from '../../src/lib/format.js'

// 2 Dec 2026, 2 PM in Pakistan (9 AM UTC)
const now = new Date('2026-12-02T09:00:00Z')

test('today, tomorrow, then the weekday', () => {
  assert.equal(nextTripLabel('2026-12-02T21:00', now), 'Today 9 PM')
  assert.equal(nextTripLabel('2026-12-03T08:30', now), 'Tomorrow 8:30 AM')
  assert.equal(nextTripLabel('2026-12-04T07:00', now), 'Fri 7 AM')
})

test('a short label names tomorrow by its weekday', () => {
  assert.equal(nextTripLabel('2026-12-03T22:30', now, true), 'Thu 10:30 PM')
  assert.equal(nextTripLabel('2026-12-02T21:00', now, true), 'Today 9 PM')
})

test('midnight and noon read the usual way', () => {
  assert.equal(nextTripLabel('2026-12-03T00:00', now), 'Tomorrow 12 AM')
  assert.equal(nextTripLabel('2026-12-03T12:05', now), 'Tomorrow 12:05 PM')
})

test('only the earliest trip from each city counts', () => {
  const trips = [
    { origin: 'Islamabad', departure: '2026-12-03T09:00' },
    { origin: 'Islamabad', departure: '2026-12-03T07:00' },
    { origin: 'Lahore', departure: '2026-12-04T10:00' },
  ]
  assert.deepEqual(nextTrips(trips), { Islamabad: '2026-12-03T07:00', Lahore: '2026-12-04T10:00' })
  assert.deepEqual(nextTrips([]), {})
})
