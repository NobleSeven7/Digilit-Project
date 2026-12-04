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

**This is why phase A must be live first.** Phase A is already live and verified.

## The client fix in this PR: a failed call is "unavailable", never a guess

Before this PR, if one of the four calls failed (or the function was missing), the live app quietly worked the answer out from the rows the account could read. While every delivery was readable that was close enough. After phase B those rows are only the person's own, so a trip with 6 kg booked by someone else would have looked fully free (10 kg), and a Dashboard would have shown personal numbers as if they were global. So in live mode (real accounts):

| Call fails | The screen | Actions blocked |
|---|---|---|
| `trip_space()` | Matches, Post a parcel, Carry and Delivery say "Space left on trips is unavailable right now" with a **Try again** button. Matches shows no carrier at all | Requesting a carrier, posting a parcel, offering to carry, the second accept (which books space), decline and withdraw (they decide the parcel's status from capacity) |
| `carrier_ratings()` | A notice with Try again above the Matches list, and each card says "Rating unavailable right now" (not "No ratings yet") | none |
| `dashboard_totals()` | "The totals are unavailable right now" with Try again, in place of the numbers, bars and charts. Needs attention and Recent deliveries (your own records) still show | none |
| `waiting_parcels()` | Carry says "The list of waiting parcels is unavailable right now" with Try again | offering to carry |

Rules kept: **a successful empty answer is a valid result** (no bookings means the trip shows its full space, no ratings means "No ratings yet", all-zero totals are shown). The demo has no database calls and works exactly as before. As a last safety net, if code still asks how much is booked on a trip while the call has failed, the answer is "full", so no trip can look available by accident. "Try again" asks the server for everything again.

**Regression case** (`tests/unit/unavailable.test.js`): a 10 kg trip, 6 kg booked by another account, `trip_space` failing. The sender's Matches screen shows "unavailable" with Try again, no carrier card, no request button and no 10 kg anywhere. After the retry succeeds, the carrier shows 4 kg spare (10 kg posted) and can be requested; a 5 kg parcel no longer fits. The same file covers a successful empty answer, failed ratings and totals, Post a parcel and Carry. With the Matches guard or the safety net taken out, the matching test fails.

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

The client fix adds 12 unit and screen tests (76 unit tests in all; 29 of 29 end-to-end and the design check still pass). **Not tested:** the Try again button being clicked in a real browser against a real failing server, anything on live Supabase, and Supabase Realtime. Realtime follows the same read rules, so a person should only receive live updates for deliveries they are on, but that is not checked here.

## Deployment order (after your approval; production is untouched)

**The client fix goes live first, then the SQL.**

1. Phase A is already live (`08-read-functions.sql` run, verified).
2. Merge this PR and wait for the Pages deployment to finish. The site now says "unavailable" instead of guessing. Check that Dashboard, Matches, Carry and History look the same as before while the four `rpc` calls (Network tab, filter `rpc`) return 200.
3. Supabase > SQL Editor, new tab: run `database/09-read-rules.sql`. It should finish with Success.
4. New tab: run `database/tests-09.sql`. A clean finish with no error means every check passed (the editor does not show the PASS lines).
5. Reload as a sender, a carrier and, if you have one, a signed-in account with no deliveries. The screens should look the same as in step 2.

Do not run step 3 before step 2 is deployed: an older site would still work the numbers out from the readable rows.

## Rollback

Run `database/09-undo-read-rules.sql` in the SQL Editor. It puts back the two open read rules. No app change is needed: the app works the same with the wider rule, and the "unavailable" handling only matters if a call fails. Phase A stays in place.

## Not in this PR

- **Phase C:** closing parcel and trip reads, the "Carriers found" trigger, storing who started a delivery, and the overbooking fix. Needs its own approval.
- A delivery's `senderAccepted` / `carrierAccepted` flags and the sender-name screen rule are unchanged.
