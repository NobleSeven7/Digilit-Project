// Phase B check on a LOCAL database: after 09-read-rules.sql, who can read
// deliveries and ratings directly, and do matching capacity, carrier rating
// averages and the Dashboard still come out the same for everyone?
//
//   PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg tests/db/build.sh 08-read-functions 09-read-rules
//   PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg node tests/db/phase-b.js
//
// Needs psql. It never connects to Supabase: it uses PGDATABASE (default
// raasta_local) and rebuilds its own test data.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import { stateFromRows } from '../../src/lib/serverRows.js'
import { tripSpaceFromRows, carrierRatingsFromRows, dashboardTotalsFrom, totalsFromJson } from '../../src/lib/summaries.js'
import { bookedKg } from '../../src/lib/matching.js'
import { ratingForCarrier, ratingReceived } from '../../src/lib/ratings.js'
import { visibleDeliveries, recentDeliveries } from '../../src/lib/access.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const env = { ...process.env, PGDATABASE: process.env.PGDATABASE || 'raasta_local' }
const run = (sql) => execFileSync('psql', ['-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: sql, env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
const json = (sql) => JSON.parse(run(sql).trim().split('\n').filter(Boolean).pop() || 'null')

const ids = {
  sender1: '00000000-0000-4000-8000-000000000001', sender2: '00000000-0000-4000-8000-000000000002',
  carrier1: '00000000-0000-4000-8000-000000000011', carrier2: '00000000-0000-4000-8000-000000000012',
  admin: '00000000-0000-4000-8000-0000000000aa', outsider: '00000000-0000-4000-8000-000000000099',
}
const people = [
  ['sender one', { id: ids.sender1, role: 'sender', name: 'Sender One' }],
  ['sender two', { id: ids.sender2, role: 'sender', name: 'Sender Two' }],
  ['carrier one', { id: ids.carrier1, role: 'carrier', name: 'Carrier One' }],
  ['carrier two', { id: ids.carrier2, role: 'carrier', name: 'Carrier Two' }],
  ['admin', { id: ids.admin, role: 'sender', name: 'Admin Person', isAdmin: true }],
  ['unrelated signed-in account', { id: ids.outsider, role: 'sender', name: 'Outsider' }],
]

// Read as one signed-in person (rolled back, nothing kept).
const asUser = (id, call) => json(`
  begin;
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);
  ${call};
  rollback;`)
const readAs = (id, table) => asUser(id, `select coalesce(jsonb_agg(t), '[]'::jsonb) from public.${table} t`)
const fnRows = (id, fn) => asUser(id, `select coalesce(jsonb_agg(f), '[]'::jsonb) from public.${fn}() f`)

let checks = 0
const ok = (label) => { checks += 1; console.log(`PASS  ${label}`) }
const sorted = (list) => [...list].sort()

// ---- Data: the mixed set from phase A, plus a signed-in account that takes part in nothing.
run('truncate ratings, messages, delivery_codes, deliveries, shipments, journeys, profiles, auth.users cascade;')
run(readFileSync(path.join(here, 'seed-mixed.sql'), 'utf8'))
run(`insert into auth.users (id, raw_user_meta_data) values ('${ids.outsider}', '{"name": "Outsider", "role": "sender"}');`)

// What the owner sees (everything): the "before phase B" picture.
const everything = (t) => json(`select coalesce(jsonb_agg(t), '[]'::jsonb) from public.${t} t`)
const full = {
  journeys: everything('journeys'), shipments: everything('shipments'),
  deliveries: everything('deliveries'), ratings: everything('ratings'),
}
const fullState = stateFromRows({ ...full, codes: [], messages: [] })
const oldTotals = dashboardTotalsFrom(fullState)

// Who takes part in which delivery, worked out by hand from the rows.
const senderOfParcel = Object.fromEntries(full.shipments.map((s) => [s.id, s.sender_id]))
const carrierOfTrip = Object.fromEntries(full.journeys.map((j) => [j.id, j.carrier_id]))
const expectedDeliveries = (id) => (id === ids.admin
  ? full.deliveries.map((d) => d.id)
  : full.deliveries.filter((d) => senderOfParcel[d.shipment_id] === id || carrierOfTrip[d.journey_id] === id).map((d) => d.id))

for (const [name, profile] of people) {
  const wantD = sorted(expectedDeliveries(profile.id))
  const gotD = sorted(readAs(profile.id, 'deliveries').map((d) => d.id))
  assert.deepEqual(gotD, wantD, `${name}: deliveries read directly`)
  const wantR = sorted(full.ratings.filter((r) => wantD.includes(r.delivery_id)).map((r) => r.id))
  const ratingRows = readAs(profile.id, 'ratings')
  assert.deepEqual(sorted(ratingRows.map((r) => r.id)), wantR, `${name}: ratings read directly`)
  ok(`${name}: reads ${wantD.length} deliveries and ${wantR.length} ratings directly, exactly the ones they take part in${profile.isAdmin ? ' (the admin sees all)' : ''}`)
}

// Rating comments: only the two people on the delivery and the admin.
const commentsSeenBy = (id) => readAs(id, 'ratings').filter((r) => r.comment).map((r) => r.comment).sort()
assert.deepEqual(commentsSeenBy(ids.outsider), [], 'an unrelated account reads a comment')
assert.deepEqual(commentsSeenBy(ids.sender2), [], 'sender two reads a comment on someone else\'s delivery (their own have none)')
assert.ok(commentsSeenBy(ids.sender1).includes('Private comment') && commentsSeenBy(ids.sender1).includes('Late'), 'a sender cannot read the comments on their own deliveries')
assert.ok(commentsSeenBy(ids.carrier1).includes('Private comment') && commentsSeenBy(ids.carrier1).includes('Fast'), 'a carrier cannot read the comments on their own deliveries')
assert.ok(!commentsSeenBy(ids.carrier2).includes('Private comment'), 'a carrier reads a comment on another carrier\'s delivery')
assert.equal(commentsSeenBy(ids.admin).length, 3, 'the admin does not read every comment')
ok('rating comments: only the two people on the delivery and the admin can read them')

// Signed-out visitor: refused with SQLSTATE 42501 (permission denied), nothing read.
for (const table of ['deliveries', 'ratings']) {
  let error = ''
  try { run(`\\set VERBOSITY sqlstate\nbegin; set local role anon; select * from public.${table}; rollback;`) } catch (e) { error = String(e.stderr) }
  assert.match(error, /42501/, `signed-out visitor was not refused on ${table}: ${error || 'allowed'}`)
}
ok('signed-out visitor: refused on deliveries and on ratings with SQLSTATE 42501')

// Parcels and trips stay readable by every signed-in account until phase C.
const shipmentsSeen = readAs(ids.outsider, 'shipments').length
assert.equal(shipmentsSeen, full.shipments.length)
assert.equal(readAs(ids.outsider, 'journeys').length, full.journeys.length)
ok('phase B leaves parcels and trips readable by every signed-in account (phase C)')

// ---- The app as each person now gets it: broad parcels and trips, only their own
// deliveries and ratings, and the totals from the four functions.
for (const [name, profile] of people) {
  const summaries = {
    tripSpace: tripSpaceFromRows(fnRows(profile.id, 'trip_space')),
    carrierRatings: carrierRatingsFromRows(fnRows(profile.id, 'carrier_ratings')),
  }
  const state = {
    ...stateFromRows({
      journeys: readAs(profile.id, 'journeys'), shipments: readAs(profile.id, 'shipments'),
      deliveries: readAs(profile.id, 'deliveries'), ratings: readAs(profile.id, 'ratings'), codes: [], messages: [],
    }),
    summaries,
  }
  // Matching capacity: space still free on every trip, with and without a parcel left out.
  for (const j of fullState.journeys) {
    for (const except of [null, 'p5', 'p7']) {
      const want = bookedKg(j, fullState, except)
      const got = bookedKg(state.journeys.find((x) => x.id === j.id), state, except)
      // The one parcel left out only counts when this person can see its delivery
      // (a sender leaves out their own parcel); compare against that case.
      const mayHide = visibleDeliveries(state, profile, undefined).some((d) => d.shipmentId === except)
      if (except === null || mayHide || profile.isAdmin) assert.equal(got, want, `${name}: booked kg on ${j.id} leaving out ${except}`)
    }
  }
  ok(`${name}: matching capacity (booked kg per trip) is the same as with every delivery readable`)

  // Carrier rating averages on the Matches cards.
  for (const j of fullState.journeys) {
    const want = ratingForCarrier(j, fullState, true)
    const got = ratingForCarrier(state.journeys.find((x) => x.id === j.id), state, true)
    assert.deepEqual(got, want, `${name}: carrier rating on ${j.id}`)
  }
  ok(`${name}: carrier rating averages on Matches are the same as before`)

  // Dashboard totals.
  const t = totalsFromJson(asUser(profile.id, 'select public.dashboard_totals()'))
  assert.deepEqual(t.byStatus, oldTotals.byStatus)
  for (const key of ['shipments', 'matches', 'delivered', 'costSaved', 'savedPercent', 'timed', 'utilisationCount']) {
    assert.equal(t[key], oldTotals[key], `${name}: dashboard ${key}`)
  }
  ok(`${name}: Dashboard totals (dashboard_totals) are the same as before`)

  // The screens that were already scoped by account: same deliveries as before.
  const scoped = (s) => visibleDeliveries(s, profile, undefined).map((d) => d.id).sort()
  assert.deepEqual(scoped(state), scoped(fullState), `${name}: their own deliveries`)
  assert.deepEqual(recentDeliveries(state, profile, undefined).map((d) => d.id), recentDeliveries(fullState, profile, undefined).map((d) => d.id), `${name}: recent deliveries`)
  assert.deepEqual(ratingReceived(profile, state), ratingReceived(profile, fullState), `${name}: ratings received`)
  ok(`${name}: their own deliveries, Recent deliveries and ratings received are the same as before`)
}

console.log(`\n${checks} checks passed`)
