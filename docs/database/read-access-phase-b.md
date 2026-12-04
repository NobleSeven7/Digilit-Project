# Read access, phase B: deliveries and ratings readable only by the people on them

**Status: built and tested on a local database only. Nothing has been run in Supabase. Phase C is not part of this.**

## What changes

Two read rules, in `database/09-read-rules.sql`. Nothing else in the database changes, and **no app code changes**.

| Table | Before | After |
|---|---|---|
| `deliveries` | any signed-in account reads every delivery | the sender and the carrier on that delivery, and the admin |
| `ratings` (stars **and** comment) | any signed-in account reads every rating | the sender and the carrier on the delivery the rating belongs to, and the admin |
| signed-out visitor | nothing (no table rights) | nothing (unchanged, refused with SQLSTATE 42501) |

"The sender and the carrier on that delivery" is the same check the codes, chat and photo rules already use (`takes_part_in`, by account id). Writing is unchanged: the insert, update and delete rules were already limited to the people on a delivery.

**Still readable by every signed-in account until phase C:** parcels (`shipments`) and trips (`journeys`), including the sender name on a parcel. Phase B does not touch them.

## Why the app keeps working

The four phase A functions run with the database's own rights, so they still add up everyone's rows even though an account can no longer read them one by one:

| What the app needs | Comes from | Needs the rows? |
|---|---|---|
| Space already booked on every trip (matching capacity, and the reasons a trip is rejected) | `trip_space()` | no |
| Carrier rating averages on the Matches cards | `carrier_ratings()` | no |
| Dashboard totals, savings percentage | `dashboard_totals()` | no |
| Waiting parcels and the trips a carrier declined | `waiting_parcels()` | no |
| Your own deliveries, History, Recent deliveries, "ratings received", the Delivery page | your own rows | yes, and you can still read them |
| Admin page | all rows | yes, the admin can read them |

**This is why phase A must be live first.** If `08-read-functions.sql` were missing, the app would fall back to adding up the rows an account can read, which after this change are only its own, and the numbers would be wrong. Phase A is already live and verified.

## What was tested (local database, demo data)

`tests/db/phase-b.js` reads the tables directly as six people and builds the app's state from only what each can read, plus the four functions. For each person it checks that matching capacity (booked kg on every trip, with and without a parcel left out), the carrier averages, the Dashboard totals, their own deliveries, Recent deliveries and "ratings received" are **identical** to the numbers when every delivery is readable. 33 checks.

| Who | Deliveries read directly | Ratings read directly |
|---|---|---|
| Sender one | only their own parcels' deliveries | the ratings on those, with comments |
| Sender two | only their own | only on theirs |
| Carrier one, carrier two | only on their own trips | only on those, with comments |
| Admin | all | all, with comments |
| Unrelated signed-in account | none | none, no comments |
| Signed-out visitor | refused (42501) | refused (42501) |

`database/tests-09.sql` (for the Supabase SQL Editor, rolls back, 21 PASS locally) repeats the permission checks with its own test people, shows that the summaries still work for an account that cannot read the rows, and checks that a sender can still create a delivery and read it straight back. The existing `tests.sql` (54 PASS), `tests-08.sql` (28 PASS) and the phase A comparison (35 checks) all still pass with the new rules in place. With the old open rules put back, the new tests fail, as they should.

**Not tested:** anything on live Supabase, and Supabase Realtime. Realtime follows the same read rules, so a person should only receive live updates for deliveries they are on, but that is not checked here.

## Deployment order (after your approval; production is untouched)

1. Phase A is already live (`08-read-functions.sql` run, verified).
2. Supabase > SQL Editor, new tab: run `database/09-read-rules.sql`. It should finish with Success.
3. New tab: run `database/tests-09.sql`. A clean finish with no error means every check passed (the editor does not show the PASS lines).
4. Reload as a sender, a carrier and, if you have one, a signed-in account with no deliveries. Dashboard, Matches (space left, carrier ratings), Carry, Delivery and History should look the same as before. Network tab filtered for `rpc`: the four calls should still return 200.

Merging this PR changes nothing by itself: it only adds SQL, tests and this note, so the merge and the SQL can happen in either order.

## Rollback

Run `database/09-undo-read-rules.sql` in the SQL Editor. It puts back the two open read rules. No app change is needed, because the app works the same with the wider rule. Phase A stays in place.

## Not in this PR

- **Phase C:** closing parcel and trip reads, the "Carriers found" trigger, storing who started a delivery, and the overbooking fix. Needs its own approval.
- A delivery's `senderAccepted` / `carrierAccepted` flags and the sender-name screen rule are unchanged.
