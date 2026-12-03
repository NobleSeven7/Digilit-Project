# PR 3: access notes (live accounts)

Read from the code and the SQL rules, plus unit tests of the interface rule. Not tested with a real signed-in account: the end-to-end tests run in demo mode only.

## Part 1: what the interface shows

One rule, in `src/lib/access.js`. With real accounts, "me" is the **account id** (`profile.id`), compared with `senderId` on a parcel and `carrierId` on a trip (read from the database rows). Display names are not used, so two accounts with the same name are kept apart. The demo has no ids and still uses name and role.

| Who | What they see |
|---|---|
| Real account, not the admin | Only deliveries (and the parcels on them) they take part in as sender or carrier. |
| Admin | Everything. |
| Demo (fictional people) | Everything. |

Where it is used:

| Place | Rule |
|---|---|
| Dashboard, Needs attention | Own cases only (admin and demo: all). |
| Dashboard, Recent deliveries | Own deliveries only. The list is filtered first and the newest four are taken after, so an older delivery of theirs is not pushed out by other people's newer ones. |
| Dashboard, The numbers so far, Parcels by status, Spare capacity used, Coordination steps | **Not scoped on purpose.** They are totals over everyone and are labelled "These totals count every parcel, trip and delivery in RaastaShare, not only yours." They show no names. |
| Delivery page | The picker lists only their own deliveries. A link to someone else's delivery is ignored and their newest is shown. With none, the empty state is shown. The sender and carrier checks that unlock buttons use the same id rule. |
| History | Own parcels and trips, by id. "Your rating" is the ratings received on the account's own deliveries (matched by delivery id and rater role: a sender receives what carriers left, a carrier what senders left), so same-name accounts and renamed accounts are not mixed up. |
| Matches, carrier cards | With real accounts, the rating on each card is the ratings senders left on deliveries of that carrier's account id, the same number the carrier sees in History. A live trip with no carrier id shows "No ratings yet". The demo still uses the fictional name. |
| Matches (own parcels first in the picker), red dot on the Delivery tab | Same id rule. |
| Admin | Unchanged: non-admins see only "Only the RaastaShare admin can review requests". |

Unit tests (tests/unit/access.test.js): two accounts with the same display name, an account with zero deliveries, a participant whose delivery is older than the four newest overall, the Delivery picker/link/fallback, the admin and demo views, ratings received (same-name accounts with different ratings, a renamed account, an unrated account showing "No ratings yet", a carrier's own ratings, the demo, and Matches cards for two same-name carriers equal to their History numbers), and that the owner id is read from the row and never written back.

## Part 2: what the database permits (not changed in this PR)

The interface hides records, but the database still lets any signed-in person read them (database/02-sign-in-and-rules.sql: `using (true)` on journeys, shipments and deliveries, plus ratings in 05-upgrades.sql). Someone who calls the API directly can read other people's parcels, trips and deliveries, including names, routes, prices and statuses. Codes, messages and photos are already limited to the people on the delivery and the admin, and only they and the admin can change a delivery.

Which broad reads the app needs for matching:

| Read | Needed because |
|---|---|
| All trips (journeys) | A sender's parcel is ranked against every open trip. |
| Trips' booked space, which needs **all deliveries** (status, journey, parcel weight) | The matching engine subtracts space already booked on each trip (`bookedKg` in src/lib/matching.js) to know what is left. |
| Parcels waiting for a carrier | A carrier's "Parcels for your journey" list checks every waiting parcel. |
| Ratings | Shown on carrier cards. |

Not needed: other people's delivery rows in full (names, price, escrow, dispute text), other senders' parcel details beyond what a carrier needs, and anyone's delivery for the Dashboard totals beyond counts.

## Part 3: database changes to review separately (not in this PR)

Proposals only; each needs its own review and would change what the live app can do:
1. Make `deliveries` readable only by the people on them and the admin. Matching would then need a small server function that returns booked kilograms per trip (no names or prices), because carriers and senders could no longer count other people's bookings themselves.
2. Offer shipments to carriers only while they are waiting for a carrier, and show senders only the fields matching needs.
3. Replace the Dashboard totals with a server function that returns counts only.

Until then, the interface rule above is a courtesy of the screens, not a security boundary.

## Not verified
- A real sender, carrier or admin account in the live app.
- Submitting the live Sign in form.
- Screen-reader behaviour.
