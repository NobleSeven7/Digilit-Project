# PR 3: live-mode access notes

Read from the code and the SQL rules. Not tested with a real signed-in account.

## Dashboard sections with real accounts (a signed-in person who is not the admin)

| Section | Scoped to the account? |
|---|---|
| Needs attention | Yes. Shows only cases on the person's own parcels and trips. The admin sees every case. |
| The numbers so far (totals, matches, time, cost saved) | No. Counts everyone's records. Totals only, no names. |
| Parcels by status | No. Counts everyone's parcels. |
| Spare capacity used, Coordination steps | No. Based on everyone's records. |
| Recent deliveries | **No.** Shows the four newest deliveries of everyone, with sender and carrier names, route and price, each linking to the delivery page. |

Why: the database lets any signed-in person read all parcels, trips and deliveries (`using (true)` in database/02-sign-in-and-rules.sql). Codes, messages and photos are limited to the people on the delivery and the admin, and only they and the admin can change a delivery.

In the demo (no real accounts) every section shows everything, because all people are fictional.

## Other pages
- Admin: a non-admin with a real account sees only "Only the RaastaShare admin can review requests" (src/pages/Admin.jsx). The Admin tab is shown only to admins.
- History: shows only the signed-in person's own parcels (sender) or trips (carrier).

## Not verified
- A real sender account opening Admin or the Dashboard.
- Submitting the live Sign in form.
- Screen-reader behaviour.
