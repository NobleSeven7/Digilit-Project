// Phase A check on a LOCAL database: for the same data, does each new database
// function give the same answer as the app's own calculation (the old way)?
// It also lists the fields each role gets back and what is refused.
//
//   PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg tests/db/build.sh 08-read-functions
//   PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg node tests/db/compare.js
//
// Needs psql. It never connects to Supabase: it uses the database named by
// PGDATABASE (default raasta_local) and rebuilds the test data itself.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import { stateFromRows } from '../../src/lib/serverRows.js'
import {
  tripSpaceFrom, tripSpaceFromRows, waitingParcelsFrom, waitingFromRows,
  carrierRatingsFrom, carrierRatingsFromRows, dashboardTotalsFrom, totalsFromJson,
} from '../../src/lib/summaries.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const env = { ...process.env, PGDATABASE: process.env.PGDATABASE || 'raasta_local' }
const run = (sql) => execFileSync('psql', ['-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: sql, env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
const json = (sql) => JSON.parse(run(sql).trim().split('\n').filter(Boolean).pop() || 'null')

const ids = {
  sender1: '00000000-0000-4000-8000-000000000001', sender2: '00000000-0000-4000-8000-000000000002',
  carrier1: '00000000-0000-4000-8000-000000000011', carrier2: '00000000-0000-4000-8000-000000000012',
  admin: '00000000-0000-4000-8000-0000000000aa',
}
const roles = [
  ['sender', { id: ids.sender1, role: 'sender', name: 'Sender One' }],
  ['carrier one', { id: ids.carrier1, role: 'carrier', name: 'Carrier One' }],
  ['carrier two', { id: ids.carrier2, role: 'carrier', name: 'Carrier Two' }],
  ['admin', { id: ids.admin, role: 'sender', name: 'Admin Person', isAdmin: true }],
]

// Call a function as one signed-in person (rolled back, nothing kept).
const asUser = (id, call) => json(`
  begin;
  set local role authenticated;
  select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);
  ${call};
  rollback;`)
const rows = (id, fn) => asUser(id, `select coalesce(jsonb_agg(f), '[]'::jsonb) from public.${fn}() f`) || []
const totals = (id) => asUser(id, 'select public.dashboard_totals()')

// What the app's own calculation sees: every table, read by the database owner.
function appState() {
  const all = (t) => json(`select coalesce(jsonb_agg(t), '[]'::jsonb) from public.${t} t`)
  return stateFromRows({
    journeys: all('journeys'), shipments: all('shipments'), deliveries: all('deliveries'),
    codes: [], messages: [], ratings: all('ratings'),
  })
}

const close = (a, b, label) => {
  if (a === null || b === null) return assert.equal(a, b, label)
  assert.ok(Math.abs(a - b) < 1e-9, `${label}: ${a} vs ${b}`)
}
let checks = 0
const ok = (label) => { checks += 1; console.log(`PASS  ${label}`) }

function compareAll(scenario) {
  const state = appState()
  // Old way: the app's calculation on the full data.
  const oldTotals = dashboardTotalsFrom(state)
  const oldSpace = tripSpaceFrom(state)
  const oldRatings = carrierRatingsFrom(state)

  for (const [name, profile] of roles) {
    // C4 dashboard totals
    const t = totalsFromJson(totals(profile.id))
    assert.deepEqual(t.byStatus, oldTotals.byStatus, `${scenario}/${name}: parcels by status`)
    for (const key of ['shipments', 'matches', 'delivered', 'costSaved', 'savedPercent', 'timed', 'utilisationCount']) {
      assert.equal(t[key], oldTotals[key], `${scenario}/${name}: ${key}`)
    }
    close(t.avgMatchingMs, oldTotals.avgMatchingMs, `${scenario}/${name}: average matching time`)
    close(t.avgUtilisationPct, oldTotals.avgUtilisationPct, `${scenario}/${name}: capacity use`)
    ok(`${scenario}: dashboard_totals as ${name} equals the app's own totals`)

    // C1 booked space
    const rowsSpace = rows(profile.id, 'trip_space')
    assert.deepEqual(tripSpaceFromRows(rowsSpace), oldSpace, `${scenario}/${name}: trip space`)
    assert.deepEqual([...new Set(rowsSpace.flatMap((r) => Object.keys(r)))].sort(), rowsSpace.length ? ['booked_kg', 'journey_id'] : [])
    ok(`${scenario}: trip_space as ${name} equals the app's booked kg, two columns only`)

    // C3 carrier ratings
    const rowsRatings = rows(profile.id, 'carrier_ratings')
    assert.deepEqual(carrierRatingsFromRows(rowsRatings), oldRatings, `${scenario}/${name}: ratings`)
    assert.deepEqual([...new Set(rowsRatings.flatMap((r) => Object.keys(r)))].sort(), rowsRatings.length ? ['average', 'carrier_id', 'n'] : [])
    ok(`${scenario}: carrier_ratings as ${name} equals the app's averages, no comments`)

    // C2 waiting parcels
    const rowsWaiting = rows(profile.id, 'waiting_parcels')
    const sortById = (list) => [...list].sort((a, b) => a.id.localeCompare(b.id))
    const mayList = profile.role === 'carrier' || profile.isAdmin
    const expected = mayList ? sortById(waitingParcelsFrom(state, profile)) : []
    assert.deepEqual(sortById(waitingFromRows(rowsWaiting)), expected, `${scenario}/${name}: waiting parcels`)
    const fields = [...new Set(rowsWaiting.flatMap((r) => Object.keys(r)))].sort()
    assert.deepEqual(fields, rowsWaiting.length
      ? ['declined_trip_ids', 'deadline', 'destination', 'fee', 'id', 'item_type', 'origin', 'status', 'weight_kg'].sort() : [])
    ok(`${scenario}: waiting_parcels as ${name} equals the app's list (${rowsWaiting.length} parcels)${mayList ? '' : ', empty for a sender'}`)
  }
  return { oldTotals, oldSpace, oldRatings }
}

// Signed-out visitors (the "anon" role) must have no execute privilege, and the
// refusal must be "permission denied" (SQLSTATE 42501), not just any error.
const FUNCTIONS = ['trip_space()', 'waiting_parcels()', 'carrier_ratings()', 'dashboard_totals()']
function anonRefused() {
  for (const call of FUNCTIONS) {
    assert.equal(run(`select has_function_privilege('anon', 'public.${call}', 'execute');`).trim(), 'f', `anon has EXECUTE on ${call}`)
    assert.equal(run(`select has_function_privilege('authenticated', 'public.${call}', 'execute');`).trim(), 't', `authenticated lacks EXECUTE on ${call}`)
    let error = ''
    try { run(`\\set VERBOSITY sqlstate\nbegin; set local role anon; select * from public.${call}; rollback;`) } catch (e) { error = String(e.stderr) }
    assert.match(error, /42501/, `anon call to ${call} was not refused with SQLSTATE 42501: ${error || 'allowed'}`)
  }
  ok('signed-out visitors: no EXECUTE on the four functions, calls refused with SQLSTATE 42501')
}

// ---- Scenario 1: no data at all ----------------------------------------------
run('truncate ratings, messages, delivery_codes, deliveries, shipments, journeys, profiles, auth.users cascade;')
// Give the four people profiles but no records.
run(`insert into auth.users (id, raw_user_meta_data) values
  ('${ids.sender1}', '{"name": "Sender One", "role": "sender"}'),
  ('${ids.carrier1}', '{"name": "Carrier One", "role": "carrier"}'),
  ('${ids.carrier2}', '{"name": "Carrier Two", "role": "carrier"}'),
  ('${ids.admin}', '{"name": "Admin Person", "role": "sender"}');
  update profiles set is_admin = true where name = 'Admin Person';`)
const empty = compareAll('zero data')
assert.equal(empty.oldTotals.shipments, 0)
assert.equal(empty.oldTotals.savedPercent, 0)
assert.equal(empty.oldTotals.avgMatchingMs, null)
ok('zero data: counts are 0, savings percentage is 0, averages are empty (not NaN)')

// ---- Scenario 2: every status, fractional weights ----------------------------
run('truncate ratings, messages, delivery_codes, deliveries, shipments, journeys, profiles, auth.users cascade;')
run(execFileSync('cat', [path.join(here, 'seed-mixed.sql')], { encoding: 'utf8' }))
const mixed = compareAll('mixed statuses')
// Hand-checked numbers for the seed (see the PR): 3 delivered (350, 1100, 395).
assert.equal(mixed.oldTotals.delivered, 3)
assert.equal(mixed.oldTotals.costSaved, 985 + 235 + 940)         // 1335-350, 1335-1100, 1335-395 (all three routes are medium)
assert.equal(mixed.oldTotals.savedPercent, Math.round(2160 / (3 * 1335) * 100)) // 54
assert.equal(mixed.oldTotals.matches, 8)                          // 10 deliveries, minus the declined one and the cancelled one
ok('mixed statuses: hand-checked delivered count, cost saved and savings percentage')
anonRefused()
console.log('\nMixed data, the numbers both ways agree on:')
console.log('  totals      ', JSON.stringify(mixed.oldTotals))
console.log('  booked kg   ', JSON.stringify(mixed.oldSpace))
console.log('  ratings     ', JSON.stringify(mixed.oldRatings))
console.log(`\n${checks} checks passed`)
