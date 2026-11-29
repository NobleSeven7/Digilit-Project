// Tests for reading trip times as Pakistan time, whatever the phone's zone.
//   npm run test:unit   (also try: TZ=America/Los_Angeles npm run test:unit)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pkTime, pakistanToday, dayAt } from '../../src/lib/format.js'
import { fromRow } from '../../src/lib/serverRows.js'

test('pkTime reads a departure as Pakistan time (UTC+5)', () => {
  assert.equal(pkTime('2026-11-29T08:00'), Date.UTC(2026, 10, 29, 3, 0))
  assert.equal(pkTime('2026-11-29T08:00:00'), Date.UTC(2026, 10, 29, 3, 0), 'seconds are ignored')
})

test('"today" is Pakistan\'s day: 8 pm UTC on the 28th is already the 29th in Pakistan', () => {
  const today = pakistanToday(new Date(Date.UTC(2026, 10, 28, 20, 0)))
  assert.deepEqual([today.getFullYear(), today.getMonth() + 1, today.getDate()], [2026, 11, 29])
})

test('a sample trip for tomorrow morning is still in the future', () => {
  assert.ok(pkTime(dayAt(1, 7)) > Date.now())
})

test('the "extra" notes cannot change a real column', () => {
  const row = { id: 's-1', weight_kg: 5, sender_name: 'Ayesha Khan', extra: { weightKg: 1, senderName: 'Fake', cancelledBy: 'admin' } }
  const record = fromRow('shipments', row)
  assert.equal(record.weightKg, 5)
  assert.equal(record.senderName, 'Ayesha Khan')
  assert.equal(record.cancelledBy, 'admin', 'other notes still come through')
})
