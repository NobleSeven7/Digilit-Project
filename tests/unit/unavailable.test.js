// When a database summary call fails, the screens must say "unavailable" and
// offer a retry. They must not work the answer out from the records this
// account can read (only its own), which would pass for a global result.
// A successful but empty answer is a valid result.
//
// The screens are rendered on the server with the real components (Vite loads
// them), once per state: failed call, then the retried call.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { capacityUnavailable, ratingsUnavailable, totalsUnavailable, waitingUnavailable } from '../../src/lib/availability.js'
import { withSpaceLeft, findMatches, bookedKg } from '../../src/lib/matching.js'
import { ratingForCarrier } from '../../src/lib/ratings.js'
import { tripSpaceFromRows, carrierRatingsFromRows } from '../../src/lib/summaries.js'
import { loadSummaries } from '../../src/lib/summaryCalls.js'

// ---- The case from the review: a 10 kg trip, 6 kg booked by ANOTHER account ----
const sender = { id: 'u-sender', name: 'Sara Khan', role: 'sender' }
const trip = {
  id: 'j1', carrierId: 'u-carrier', carrierName: 'Bilal Ahmed', origin: 'Islamabad', destination: 'Lahore',
  departure: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16), vehicleType: 'Car', spareKg: 10, status: 'Open',
}
const parcel = {
  id: 's1', senderId: 'u-sender', senderName: 'Sara Khan', origin: 'Islamabad', destination: 'Lahore',
  weightKg: 3, itemType: 'Small parcel', deadline: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 16),
  status: 'Carriers found', rejectedJourneyIds: [], createdAt: new Date().toISOString(),
}
// The sender's own records only: the other account's 6 kg delivery is NOT readable.
const base = { journeys: [trip], shipments: [parcel], deliveries: [], ratings: [], messages: [], codes: [] }
const failed = { ...base, summaries: { tripSpace: null, waiting: [], carrierRatings: {}, totals: null } }
const retried = { ...base, summaries: { tripSpace: tripSpaceFromRows([{ journey_id: 'j1', booked_kg: 6 }]), waiting: [], carrierRatings: {}, totals: null } }

test('a failed trip_space is "unavailable", and an empty successful answer is not', () => {
  assert.equal(capacityUnavailable(failed), true)
  assert.equal(capacityUnavailable({ ...base, summaries: { ...failed.summaries, tripSpace: tripSpaceFromRows([]) } }), false)
  assert.equal(capacityUnavailable(base), false, 'the demo has no summaries and works it out itself')
})

test('with trip_space failed, no trip looks like it has room; retrying shows 4 kg', () => {
  assert.equal(bookedKg(trip, failed), Infinity)
  assert.equal(withSpaceLeft(failed)[0].spareKg, 0, 'not 10 kg')
  assert.deepEqual(findMatches(parcel, withSpaceLeft(failed)).eligible, [], 'no carrier is offered')
  const after = withSpaceLeft(retried)[0]
  assert.equal(after.spareKg, 4)
  assert.equal(after.postedSpareKg, 10)
  assert.equal(findMatches(parcel, withSpaceLeft(retried)).eligible.length, 1)
  assert.equal(findMatches({ ...parcel, weightKg: 5 }, withSpaceLeft(retried)).eligible.length, 0, 'a 5 kg parcel does not fit 4 kg')
})

test('failed carrier ratings and totals are "unavailable", empty ones are valid', () => {
  assert.equal(ratingsUnavailable({ ...base, summaries: { ...failed.summaries, carrierRatings: null } }), true)
  assert.equal(ratingsUnavailable(failed), false, 'an empty ratings answer is a result')
  assert.deepEqual(ratingForCarrier(trip, { ...base, summaries: { ...failed.summaries, carrierRatings: null } }, true),
    { average: null, count: 0, unavailable: true }, 'not "No ratings yet"')
  assert.deepEqual(ratingForCarrier(trip, failed, true), { average: null, count: 0 }, 'a successful empty answer: no ratings yet')
  assert.equal(totalsUnavailable(failed), true)
  assert.equal(waitingUnavailable(failed), false)
  assert.equal(waitingUnavailable({ ...failed, summaries: { ...failed.summaries, waiting: null } }), true)
})

test('a retry asks the database again and picks up the answer', async () => {
  let up = false
  const fake = { rpc: async (name) => (up
    ? { data: name === 'trip_space' ? [{ journey_id: 'j1', booked_kg: 6 }] : [], error: null }
    : { data: null, error: { code: '503', message: 'down' } }) }
  assert.equal((await loadSummaries(fake)).tripSpace, null)
  up = true
  assert.deepEqual((await loadSummaries(fake)).tripSpace, { j1: 6 })
})

// ---- The screens ----
const vite = await createServer({ plugins: [react()], server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
test.after(() => vite.close())
const page = async (file, props) => {
  const mod = await vite.ssrLoadModule(file)
  return renderToStaticMarkup(createElement(mod.default, { save() {}, setProfile: null, reload() {}, ...props }))
}
const ids = (html) => [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1])

test('Matches, failed trip_space: unavailable, retry offered, no carrier shown, nothing to request', async () => {
  const html = await page('/src/pages/Matches.jsx', { state: failed, profile: sender, id: 's1' })
  assert.ok(ids(html).includes('capacity-unavailable'))
  assert.ok(ids(html).includes('retry-summary'))
  assert.ok(!ids(html).includes('carrier-card'), 'no carrier card')
  assert.ok(!ids(html).includes('request-carrier'), 'no request button')
  assert.ok(!html.includes('10 kg'), 'no 10 kg of apparent availability')
})

test('Matches, after the retry: the carrier shows 4 kg spare and can be requested', async () => {
  const html = await page('/src/pages/Matches.jsx', { state: retried, profile: sender, id: 's1' })
  assert.ok(!ids(html).includes('capacity-unavailable'))
  assert.ok(ids(html).includes('carrier-card'))
  assert.ok(ids(html).includes('request-carrier'))
  assert.match(html, /4 kg/)
  assert.ok(!html.includes('10 kg spare'), 'the posted 10 kg is not shown as free')
})

test('Matches, a successful empty trip_space: the trip shows its full 10 kg', async () => {
  const html = await page('/src/pages/Matches.jsx', { state: { ...base, summaries: { ...failed.summaries, tripSpace: {} } }, profile: sender, id: 's1' })
  assert.ok(!ids(html).includes('capacity-unavailable'))
  assert.ok(ids(html).includes('request-carrier'))
})

test('Matches, ratings failed: the card says the rating is unavailable, not "No ratings yet"', async () => {
  const state = { ...retried, summaries: { ...retried.summaries, carrierRatings: null } }
  const html = await page('/src/pages/Matches.jsx', { state, profile: sender, id: 's1' })
  assert.ok(ids(html).includes('ratings-unavailable'))
  assert.match(html, /Rating unavailable/)
  assert.ok(!html.includes('No ratings yet'))
})

test('Post a parcel, failed trip_space: unavailable with a retry, and posting is switched off', async () => {
  const html = await page('/src/pages/Sender.jsx', { state: failed, profile: sender })
  assert.ok(ids(html).includes('capacity-unavailable'))
  assert.match(html, /data-testid="post-shipment"[^>]*disabled|disabled=""[^>]*data-testid="post-shipment"/)
})

test('Carry, failed trip_space: unavailable with a retry, no parcel to offer', async () => {
  const carrier = { id: 'u-carrier', name: 'Bilal Ahmed', role: 'carrier' }
  const html = await page('/src/pages/Carrier.jsx', { state: failed, profile: carrier })
  assert.ok(ids(html).includes('capacity-unavailable'))
  assert.ok(!ids(html).includes('offer-to-carry'))
  const noWaiting = await page('/src/pages/Carrier.jsx', { state: { ...retried, summaries: { ...retried.summaries, waiting: null } }, profile: carrier })
  assert.ok(ids(noWaiting).includes('waiting-unavailable'))
})

test('Dashboard, failed totals: unavailable with a retry, no number shown as a global result', async () => {
  const html = await page('/src/pages/Dashboard.jsx', { state: failed, profile: sender })
  assert.ok(ids(html).includes('totals-unavailable'))
  assert.ok(ids(html).includes('retry-summary'))
  assert.ok(!ids(html).includes('metric-shipments'), 'no totals')
  assert.ok(ids(html).includes('needs-attention'), 'the person\'s own sections still show')
  const ok = await page('/src/pages/Dashboard.jsx', { state: { ...failed, summaries: { ...failed.summaries, totals: { shipments: 0, byStatus: {}, matches: 0, delivered: 0, costSaved: 0, savedPercent: 0, timed: 0, avgMatchingMs: null, avgUtilisationPct: null, utilisationCount: 0 } } }, profile: sender })
  assert.ok(ids(ok).includes('metric-shipments'), 'a successful all-zero answer is shown')
})

test('the demo (no summaries) is unchanged: Matches works the numbers out itself', async () => {
  const html = await page('/src/pages/Matches.jsx', { state: base, profile: sender, id: 's1' })
  assert.ok(!ids(html).includes('capacity-unavailable'))
})
