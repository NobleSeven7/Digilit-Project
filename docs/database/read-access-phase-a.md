# Read access, phase A: four read-only functions

Status: proposal in a pull request. **Nothing has been run in Supabase. Production is unchanged.**
Plan and reasoning: the "RaastaShare database access proposal" doc.

## What phase A adds

`database/08-read-functions.sql` adds four read-only functions. The app uses them for the numbers that
needed everyone's records. **No table rule changes.** What could be read before can still be read.

| Function | For | Returns | Never returns |
|---|---|---|---|
| `trip_space()` | Matches: space left on each trip | `journey_id`, `booked_kg` | names, prices, sender ids |
| `waiting_parcels()` | Carry page: parcels a carrier can offer to carry | `id, origin, destination, weight_kg, item_type, deadline, status, declined_trip_ids, fee` | sender name or id, item-check text, timings |
| `carrier_ratings()` | Matches carrier cards | `carrier_id`, `average` (1 decimal), `n` | comments, rater names |
| `dashboard_totals()` | Dashboard | one JSON object of counts and sums (keys below) | names, ids, text |

`dashboard_totals()` keys: `shipments, by_status, matches, delivered, cost_saved, saved_percent, timed,
avg_matching_ms, avg_utilisation_pct, utilisation_count`.

## Calculations, written out

- **Match:** a delivery that is not "Declined by carrier" or "Cancelled".
- **Cost saved:** over delivered deliveries only, add `max(0, 1000 - fee)` (the PKR 1,000 courier estimate minus the fee).
- **Savings percentage:** `cost_saved / (delivered x 1000) x 100`, rounded to a whole number (a half rounds up), and 0 when nothing is delivered.
  Example: fees 350 and 1100 give savings 650 and 0, so 650 / 2000 = 32.5, shown as 33.
- **Capacity use:** per match, `parcel kg / the trip's posted spare kg x 100`, averaged over all matches (the screen rounds it).
- **Time to show carrier results:** the average matching time over parcels that have one.
- **Booked space:** parcels on deliveries that are Awaiting pickup, In transit, Delivered or Disputed.
- **Fee:** PKR 200 + PKR 60 per kg, the same rule the delivery guard already enforces.

## Who can call them, and what each role gets

| Caller | `trip_space` | `waiting_parcels` | `carrier_ratings` | `dashboard_totals` |
|---|---|---|---|---|
| Signed-out visitor | refused | refused | refused | refused |
| Sender | rows | empty list | rows | totals |
| Carrier | rows | waiting parcels only (item check not pending); `declined_trip_ids` holds only that carrier's own trips | rows | totals |
| Admin | rows | same as a carrier (the admin's own trips are none) | rows | totals |

Checked on a local database by `tests/db/compare.js` and `database/tests-08.sql`.

## Old results against new results (local database)

`tests/db/compare.js` builds the database from the repo's SQL files, seeds the same data twice (no data, and a
mixed set), and compares each function with the app's own calculation for four roles: 35 checks pass.
The mixed set has every delivery status, fractional weights, a fee above PKR 1,000, parcels with and without
matching times, a parcel with a pending item check, declined trips, and ratings in both directions.

| Mixed data | Result (both ways) |
|---|---|
| Parcels / by status | 13 (3 Delivered, 1 Disputed, 3 Matched, 2 Cancelled, 2 Carriers found, 1 Retrying, 1 Flagged) |
| Matches / delivered | 8 / 3 |
| Cost saved / savings percentage | PKR 1,255 (650 + 0 + 605) / 42% |
| Average matching time | 3.05 ms over 8 parcels |
| Capacity use | 33.2% over 8 matches |
| Booked kg | j1 3.5, j2 19, j3 9.25 |
| Carrier ratings | one carrier 5 from 1, the other 4 from 2 |
| Zero data | all counts 0, savings 0%, averages empty (not NaN) |

I also broke the SQL on purpose (wrong savings divisor, a missing booked status) and the comparison failed both times.

## Deployment order (when you approve)

1. In Supabase > SQL Editor, in a new tab, run `database/08-read-functions.sql`.
2. In another new tab, run `database/tests-08.sql`: only PASS lines, nothing kept. An error starting FAIL means stop.
3. Merge this PR (the site deploys). With the functions installed the live app uses them. (Merged as written, a missing function made the app work the numbers out itself. From PR 99 on it says "unavailable" and offers a retry instead, see `read-access-phase-b.md`.)
4. Open the Dashboard and Matches as a sender and as a carrier: the totals and the space left should look as they did before.

## Rollback order

1. Revert this PR. (Do not drop the functions while the app still needs them: from PR 99 on, live screens show "unavailable" without them.)
2. In SQL Editor run `database/08-undo-read-functions.sql` (drops the four functions; safe if they are missing).

## What phase A does not do

- **Broad reads remain.** Until phase B, any signed-in account can still read every trip, parcel, delivery and rating (including rating comments) through the API. Hiding the sender's name on the Carry page is a screen change only.
- **When a carrier sees the sender's name (screen rule, `hidesSenderName` in `src/lib/access.js`).** A request the sender sent shows the name to that carrier, on Delivery and in the Carry request ("Ayesha Khan asked you to carry"). A carrier's own offer hides it everywhere on screen (Delivery, including the "Next: the sender accepts" line and the switch button, History, Dashboard recent deliveries) until the sender accepts. Admins and the sender always see it. Both directions have screen tests (e2e 28 and 29). Waiting parcels never show it.
- **This is also a screen rule, not a database rule.** Until phase B the name can still be read through the API.
- Rating comments become participant and admin only in phase B, with the rating read rule.
- The table rules are not touched in this PR.

## Proposals for later review (not in this PR, not applied)

**Phase C: mark waiting parcels "Carriers found" in the database.** Today a carrier's browser does it
(`src/pages/Carrier.jsx`), which needs read access to the parcel row. Sketch:

```sql
create or replace function public.mark_carriers_found() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('raastashare.server_change', 'on', true);
  update public.shipments s set status = 'Carriers found'
  where s.status in ('Unmatched – Retrying', 'Flagged for admin review')
    and public.another_trip_fits(s.id);
  return null;
end $$;
create trigger mark_carriers_found after insert on public.journeys
  for each row execute function public.mark_carriers_found();
```

**Phase C note: creating a delivery does not mean the sender accepted.** When a sender requests a carrier, the delivery is created with both accept flags false. The app has no stored "who started this", so today a carrier's offer is recognised as "carrier accepted, sender not yet". Side effect: a carrier who accepts a sender's request before the sender has accepted is hidden the same way until the sender accepts (the safe side). Phase C should store the starter (for example a `started_by` column set by a server function) and have the name rule use it, instead of inferring it from the accept flags.

**Separate fix: overbooking.** `guard_delivery` checks the trip's posted space (`spare_kg`), not the space already
booked, so two senders can overbook a trip at the same moment. Sketch, inside the new-delivery check:

```sql
if trip.spare_kg - coalesce((
     select sum(s2.weight_kg) from public.deliveries d2
     join public.shipments s2 on s2.id = d2.shipment_id
     where d2.journey_id = trip.id
       and d2.status in ('Awaiting pickup', 'In transit', 'Delivered', 'Disputed')), 0) < parcel.weight_kg then
  raise exception 'This trip no longer has room for this parcel';
end if;
```
