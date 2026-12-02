# Build log

A record of what was built, where each decision came from, and errors fixed.

## Plan

1. Project setup, rule engine, pricing, storage, sample data
2. The seven pages
3. Browser tests for the 8 proposal test cases, with screenshots
4. README, this log, GitHub Pages deploy workflow

## Stage 1: setup and logic

- Created a Vite + React project by hand (plain JavaScript), with Tailwind CSS.
- Extra libraries: only Tailwind and two font packages (Bricolage Grotesque,
  Atkinson Hyperlegible), bundled so they work offline. No router library:
  `src/lib/navigation.js` switches pages using the `#/page` part of the address.
- `src/lib/matching.js`: the four rules and the score.
- `src/lib/pricing.js`: PKR 200 + PKR 60 per kg.
- `src/lib/storage.js`: saves everything in localStorage.
- `src/lib/webhook.js`: posts to `VITE_WEBHOOK_URL`; if it is empty the record
  is kept locally and noted in the sync log.
- `src/data/sampleData.js`: fictional data, including the Islamabad → Lahore
  5 kg demo case. Dates are calculated from today so the demo does not expire.
- Checked the engine on the demo case before building pages: Bilal 75,
  Sana 60, Usman 56; Hamza rejected on route, Nida on timing, Imran on capacity.

## Stage 2: pages

Home, Send, Carry, Matches, Delivery, Admin, Dashboard, plus a "Reset demo
data" button in the footer of every page.

Design direction (approved before building): motorway-sign green `#0B6B43`,
cool off-white background, amber for "held in escrow", red for failed rules;
a "route line" (two stops joined by a road) on every shipment, which becomes
the progress tracker on the Delivery page. Pass and fail always show an icon
and a word, not colour alone.

## Stage 3: tests

`tests/run-tests.cjs` runs the 8 proposal test cases in a real Chromium
browser. Result of the run on the built app: 8 of 8 passed. Screenshots are in
`test-screenshots/`.

| # | Test case | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | 5 kg small parcel, Islamabad → Lahore | Match found and ranked | 3 carriers matched; best match Bilal Ahmed, 75 / 100 | Pass |
| 2 | Carrier travelling Islamabad → Karachi | Rejected (route) | Hamza Sheikh rejected, route failed | Pass |
| 3 | Carrier departs after deadline | Rejected (timing) | Nida Raza rejected, timing failed | Pass |
| 4 | 20 kg package, carrier has 10 kg spare | Rejected (capacity) | Bilal Ahmed rejected, capacity failed | Pass |
| 5 | Fragile item, motorbike carrier | Rejected (compatibility) | Usman Tariq rejected, compatibility failed | Pass |
| 6 | Two carriers pass all rules | Higher score first | Bilal (75), Sana (60), Usman (56) | Pass |
| 7 | Wrong delivery OTP | Payment stays in escrow | "PKR 500 stays in escrow", status Held in escrow | Pass |
| 8 | Correct delivery OTP | PKR 500 released; row added to Google Sheets | PKR 500 released to carrier; `delivery` row with "Released to carrier" added to Google Sheets | Pass |

Note on test 8: the automated run has no webhook URL, so it confirms the
payment release and that the delivery record is handed to the webhook sender.
The Google Sheets half was confirmed by hand on 10 Nov 2026 with the team's
live Make.com scenario: one Islamabad → Lahore 5 kg delivery produced a
`shipment` row, a `match` row (PKR 500, "Held in escrow") and a `delivery`
row (PKR 500, "Released to carrier", with the delivery time).

## Decisions taken from the proposal

- Four eligibility rules, all must pass (section 2, step 1).
- Score: time buffer 50 or 25, plus capacity fit 50 × (package kg ÷ spare kg) (step 2).
- Vehicle–item compatibility table and the 10 kg / 15 kg limits.
- Pricing: PKR 200 base + PKR 60 per kg; PKR 1,000 courier baseline.
- Two random 4-digit OTPs, shown in the app instead of SMS.
- Escrow held on acceptance, released on the correct delivery OTP.
- "Unmatched – Retrying" when no carrier passes or the carrier declines, with
  the next-ranked carrier offered; flagged for admin after 2 hours.
- Disputes freeze the escrow and go to a human admin.
- Demo profiles instead of login; fictional data only.
- Nothing from the future-work list was built.

## Assumptions added (not stated in the proposal)

1. **Trip durations.** "Perishables in a car on trips under 6 hours" needs a
   trip length, so `constants.js` has a table of approximate road hours.
2. **Weight limits belong to the Compatibility rule.** A parcel over 10 kg on
   a motorbike (or 15 kg with a bus traveller) fails Compatibility.
3. **Timing is strict.** The carrier must depart before the deadline, not at it.
4. **Ties.** Equal scores are ordered by earlier departure.
5. **Both users accept on one device.** The Delivery page has separate
   "Accept as sender" and "Accept as carrier" buttons, plus "Decline".
6. **Matching time** is measured in the browser from pressing "Post shipment"
   to the ranked result, so it is a few milliseconds.
7. **Cost saved** uses the flat PKR 1,000 baseline for every completed
   delivery. That baseline is a 5 kg quote, so heavier parcels are understated.
8. **Admin actions.** The admin can cancel an unmatched request, and settle a
   dispute by releasing to the carrier or refunding the sender.
9. **A carrier's spare capacity is not reduced** after a match; each journey
   is treated as carrying one parcel for the demo.

## Errors and fixes

- **"Not eligible" badge was amber** (the "waiting" colour) on the Matches
  page. Cause: the label was missing from the red list in `StatusBadge.jsx`.
  Fixed by adding it; rebuilt and re-ran all 8 tests.
- **First push to GitHub refused (HTTP 403).** Cause: the Claude GitHub App
  did not have access to the repository at that moment. Work continued in
  local commits, and a later push of all commits succeeded.
- **Make.com only learned 13 of the 21 Sheet columns.** Cause: each event
  sent only its own fields, and Make learned the field list from the first
  sample (a shipment), so journey, match and delivery fields such as
  `carrierName` and `escrow` could not be mapped to Google Sheets. Fixed in
  `src/lib/webhook.js`: every record now sends all 21 columns in a fixed
  order, blank where they do not apply. Checked by capturing what the browser
  sends for a shipment, a match and a delivery (21 columns each), then re-ran
  all 8 tests (8 of 8 passed).
- **Match and delivery rows did not reach Google Sheets** during the first
  live test, although the app's sync log showed them as sent. Cause: the
  Make.com scenario was switched off, so Make queued the records instead of
  running them. No code change: switching the scenario on processed the queue
  and both rows appeared. (They landed in the Sheet out of order; the SentAt
  column shows the real order.)

## Stage 4: design polish pass

Visual changes only. No matching rules, scores, prices, statuses or test
steps were changed (`src/lib`, `src/data` and `tests/run-tests.cjs` are
untouched). All 8 tests re-run afterwards: 8 of 8 passed. Before and after
screenshots are in `test-screenshots/design-pass/` (made by
`tests/design-shots.cjs`).

- **Body font:** Atkinson Hyperlegible draws a slashed zero, so "1,000"
  looked like "1,θθθ". Switched the body font to Lexend (plain zeros, also
  designed for easy reading). Headings stay in Bricolage Grotesque.
- **Send page:** "Parcel details" and "Prohibited-items checklist" are now
  normal headings inside their cards instead of sitting on the border.
  A "0 of 5 checks ticked" counter (amber, turning green with a ✓ when all
  five are ticked) replaces the old hint. The disabled Post button is grey
  with a dashed outline instead of faded green. The price card now sits at
  the top of its column.
- **Delivery tracker:** completed steps and road are green, the current step
  is amber (red during a dispute), and upcoming steps are grey.
- **Home:** inner hero border removed; three fact tiles on the right
  (PKR 500 vs PKR 1,000, under 1 minute to match, 3 steps instead of 8).
  The sender and carrier choices have an icon, an arrow and a hover lift.
  "What it costs" is a side-by-side comparison with bars drawn to scale and
  a "Save 50%" badge. The steps section is renamed "How it works" so it no
  longer repeats the tile.
- **Matches:** eligible carriers show a row of ✓ chips with a "See details"
  toggle for the full rule results and score breakdown. Not-eligible
  carriers keep the full rule boxes. Every carrier has a vehicle icon, and
  scores have a small bar.
- **Navigation:** the current page is a white tab with an amber underline;
  on phones, the header shows the current page name.
- **Fixed during the pass:** "Under 1 minute" wrapped in its tile (widened
  the tile column), and tracker labels nearly touched at phone width
  (smaller labels on phones only).

## Stage 5: connect the live site to Make.com

- **Checked:** the live site was not connected. The deploy workflow built the
  app without `VITE_WEBHOOK_URL`, and `.env.local` is never uploaded, so the
  live site kept every record on the visitor's device.
- **Changed:** `.github/workflows/deploy.yml` now passes a repository secret
  named `VITE_WEBHOOK_URL` to the build. The URL is never in the code; if the
  secret is not set, the site works offline as before. Checked locally that a
  build with the variable contains the URL and a build without it does not.
- **Trade-off (team decision):** the URL is built into the public website
  code, so anyone inspecting the site could find it and send rows to the
  Sheet. Accepted for a class demo; the fix if it is misused is a new webhook
  URL in Make.com and an updated secret.
- **Confirmed on the live site (11 Nov 2026):** after the team added the
  `VITE_WEBHOOK_URL` secret and the site redeployed, a delivery completed on
  the live GitHub Pages link (carrier Usman Tariq) showed "Sent to Make.com"
  in the Admin sync log, and its row appeared in the Google Sheet.

## Stage 6: Looker Studio dashboard

Built by the team in Looker Studio, connected to the same Google Sheet that
Make.com fills. Link: https://datastudio.google.com/reporting/416cf872-9063-463b-a6c6-ff4e7b29649d

- **Metrics** (calculated fields, matching the proposal's impact metrics):
  - Total shipments: `SUM(CASE WHEN Event = "shipment" THEN 1 ELSE 0 END)`
  - Matches: `SUM(CASE WHEN Event = "match" THEN 1 ELSE 0 END)`
  - Average matching time: `AVG(MatchingMs)` (only shipment rows have a value)
  - Cost saved: `SUM(CASE WHEN Event = "delivery" THEN 1000 - Price ELSE 0 END)`
- **Charts:** four scorecards, records by event type (bar chart), and a
  completed-deliveries table filtered to `Event = delivery`.
- **First check:** 11 rows in the Sheet (4 shipments, 4 matches,
  3 deliveries) gave cost saved PKR 1,500 = 3 × (1,000 − 500), as expected.
- **Fixed during setup:** the deliveries table merged two deliveries with the
  same sender, carrier and route into one row and showed their prices added
  together (PKR 1,000). Adding `DeliveredAt` as a dimension gives each
  delivery its own row.
- The dashboard numbers differ from the in-app Dashboard on purpose: the
  app's sample data lives only in the browser, while the Sheet only holds
  records sent after Make.com was connected.

## Stage 7: tester feedback

- **Report: "the Looker Studio dashboard stopped updating".** Not an app
  fault. The tester's rows were all in the Google Sheet; Looker Studio was
  showing its saved copy of the data, which a browser reload does not
  replace. Fix: the report owner clicks "Refresh data", and the data source's
  "Data freshness" is set to the shortest time offered. The in-app Dashboard
  and the Looker Studio dashboard also count different things (the app
  includes its sample data), so their numbers are not expected to match.
- **Found in the tester's Sheet rows: the same journey posted six times in
  five seconds.** Cause: after "Post journey" the form stayed on screen and
  the confirmation appeared at the top of the page, out of view on a phone,
  so the button was tapped again. Fixed in `src/pages/Carrier.jsx`: the page
  scrolls to the confirmation, and an identical open journey (same carrier,
  route, departure, vehicle and spare kg) is refused with a message.
  Checked on a phone-sized screen: six taps add one journey, changing a
  detail allows a new one. All 8 tests re-run: 8 of 8 passed.
- **Sheet times looked 5 hours early.** The `SentAt` and `DeliveredAt`
  columns were sent in UTC (ending in `Z`), while the team and tester read
  them as Pakistan time. Changed `src/lib/webhook.js` to send both in
  Pakistan time (Asia/Karachi), written like `2026-11-11 14:42:31`, whatever
  time zone the visitor's device uses. Checked by capturing the records for a
  full delivery: at 09:42 UTC the app sent 14:42. Rows sent before this
  change stay in UTC. All 8 tests re-run: 8 of 8 passed.

## Stage 8: Home page route map

A team member liked a reference site that used a transit map as its hero.
We kept RaastaShare's own design and added the idea in our own style.

- New `src/components/RouteMap.jsx`: the Islamabad to Lahore motorway drawn
  as a route map (green road, dashed centre line, seven stops), in a white
  card on the right of the Home hero. An amber "parcel" dot rides the route
  once when the page opens and rests at Lahore; it does not move for people
  who have asked their device for reduced motion.
- The headline is larger on wide screens, and the three fact tiles moved
  from the right of the hero to a row across its bottom.
- Fixed during the change: the "I am a sender / I am a carrier" titles
  wrapped onto two lines in the narrower column; they now stay on one line.
- Visual change to the Home page only; no logic changed. All 8 tests re-run:
  8 of 8 passed. Screenshots: `test-screenshots/design-pass/route-hero-*.png`.

## Stage 9: route map on the Send page

A team suggestion: show a map while the sender picks a route, for every
route we support.

- New `src/components/CityMap.jsx`: the eight cities placed roughly where
  they are in Pakistan. The chosen From and To cities are highlighted and
  joined by a green road, and the caption gives the approximate trip time
  from the existing route table. It sits beside the From and To pickers on
  the Send page (below them on phones).
- It is a picture, not a maps service: positions are approximate, lines are
  straight, and Rawalpindi is nudged away from Islamabad so they do not
  overlap. Matching still uses exact city names, as in the proposal.
- The hand-drawn Islamabad to Lahore motorway map stays on the Home page.
- Checked all 64 From/To combinations in the browser (56 routes draw one
  road with a trip time; the 8 same-city picks show no road and a prompt).
  Fixed during the change: a clipped "Lahore" label and the demo route
  running through the "Rawalpindi" label. All 8 tests re-run: 8 of 8 passed.

## Stage 10: web of routes on the Home page

Team decision: the hand-drawn Islamabad to Lahore motorway map from Stage 8
is removed from the Home page (the Send page's city map now covers routes).
In its place the hero has a faint background web of routes.

- New `src/components/RouteWeb.jsx`: seven transit-map style lines with
  stops, drawn in a green slightly lighter than the hero and faded towards
  the headline so the text stays readable. Decoration only: it does not show
  real roads and is hidden from screen readers.
- Removed `src/components/RouteMap.jsx` and its moving-dot animation.
- The three fact tiles are back on the right of the hero.
- Home page only; no logic changed. All 8 tests re-run: 8 of 8 passed.
  Screenshots: `test-screenshots/design-pass/route-web-hero-*.png`.

## Stage 11: "How it works" as a road

The three "How it works" cards on the Home page became one road with three
numbered stops (Submit, Accept, Verify), in the same style as the route line
used across the app. The road runs left to right on wide screens and top to
bottom on phones. The idea of putting steps on a single line came from a
reference design the team looked at; the drawing and colours are our own.
Home page only; no logic changed. All 8 tests re-run: 8 of 8 passed.
Screenshots: `test-screenshots/design-pass/how-it-works-road-*.png`.

## Stage 12: phone dark mode

- **Report from a team phone:** the Home page looked near-black with bright
  green route lines and dark cards. Cause: the app has one (light) colour
  theme and did not say so, so the phone's browser, in dark mode, recoloured
  the page automatically.
- **Change:** `index.html` and `src/index.css` now declare
  `color-scheme: only light`, the standard way to ask browsers not to apply
  an automatic dark theme.
- **Not verified here:** the forced dark theme could not be reproduced in the
  test browser, so this needs checking on the phone that showed it. Some
  browsers' "force dark" settings ignore the request; if so, the fix would be
  a real dark theme. All 8 tests re-run: 8 of 8 passed.

## Stage 13: dark theme

The phone from Stage 12 uses Samsung Internet, which kept forcing its own
dark colours. Team decision: give the app a real dark theme instead of
opting out. This replaces the "light only" declaration from Stage 12.

- **How it works:** every colour in the app is a named token in
  `src/index.css`. The dark theme gives the same names dark values under
  `<html data-theme="dark">`, so no page needed its own dark styles.
- **Two new tokens** made that possible: `surface` (cards, fields, menus;
  was plain white) and `brand-ink` (green used for text and outlines, which
  must be lighter on a dark background than the green used for fills).
- **Choosing the theme** (`src/lib/theme.js`): the app follows the device's
  light or dark setting. A sun / moon button in the header switches theme,
  and the choice is remembered in the browser. A small script in
  `index.html` applies the theme before the page is drawn.
- **Checked in the browser:** a device in dark mode opens the app dark, a
  device in light mode opens it light, the switch changes theme, and the
  choice survives a reload. All seven pages were reviewed in the dark theme
  on phone and desktop sizes. The light theme's colours are unchanged.
  All 8 tests re-run: 8 of 8 passed.
- **Not verified here:** Samsung Internet itself. The dark theme should stop
  it applying its own colours, but that needs confirming on the phone.
  Screenshots: `test-screenshots/design-pass/dark-*.png`.

## Stage 14: Home page redesign

The team asked for a bolder Home page, built with three design skills as
guidance (Emil Kowalski's design skills, Impeccable and the Taste skill),
keeping the green brand colour and using diagrams instead of photos. A first,
subtler version was shown and rejected as too close to the old page.

**Home page**
- The hero is now a route map of the eight cities (`src/components/HeroMap.jsx`),
  drawn like a transit map in three greens. The Islamabad to Lahore demo
  route is drawn as a road with a "5 kg, PKR 500" tag. When the page opens,
  the routes draw themselves and an amber parcel rides that road once.
- "What it costs" is a band of motorway green with large prices, bars to
  scale and an amber "Save 50%" badge.
- New closing section with two buttons (Post a parcel, Post a journey).
- Removed: the green hero panel, the three fact tiles (their facts moved
  into the map tag and the "How it works" sentence) and the background web
  of routes (`RouteWeb.jsx`).

**Every page**
- New typeface: Barlow Condensed for headings and Barlow for text, a family
  modelled on road-sign lettering. Replaces Bricolage Grotesque and Lexend.
- Buttons shrink slightly when pressed; drawn icons replace the text symbols
  for ticks, crosses and arrows; selected text, the typing cursor, checkboxes
  and scrollbars use the brand colours.
- Layouts, matching rules and logic are unchanged.

**What was not used from the skills:** photos, shader effects and real
product logos (the team chose diagrams); the skills' checker programs and
hooks (their written rules were followed by hand). The skills are installed
in `.claude/skills`, which is not uploaded to GitHub.

**Checked:** all seven pages viewed at phone width in both themes; Home also
at desktop width; no sideways scrolling or browser errors; the phone bottom
menu no longer clips "Dashboard". All 8 tests re-run: 8 of 8 passed, and
their screenshots were re-taken. The map is a diagram: cities are roughly
placed and the lines do not follow real roads.
Screenshots: `test-screenshots/design-pass/redesign-*.png`.

## Stage 15: easier-to-read small text

- **Report from the team:** grey help text (page introductions and the hints
  under form fields) looked faint after the redesign.
- **Cause:** the grey did not change, but the new Barlow font has thinner
  strokes than the old one, so small grey text reads lighter.
- **Decision:** make the text clearer for everyone instead of adding an
  accessibility mode, which only helps people who find the switch.
- **Change** (`src/index.css`): secondary text is a darker grey in the light
  theme (#3D4C44) and a lighter one in the dark theme (#B4C4BB), and small
  print is slightly larger (15px and 13px, up from 14px and 12px).
- **Found while checking:** on narrow phones the header (logo, page name and
  theme switch) could be wider than the screen when the web fonts had not
  loaded, making the page scroll sideways. The header is now tighter on
  narrow screens, and the bottom menu sizes each label to its text.
- **Checked:** all seven pages at 320px, 360px and 390px wide, with the web
  fonts and with them blocked: no sideways scrolling and no clipped menu
  labels. All 8 tests re-run: 8 of 8 passed.
  Screenshots: `test-screenshots/design-pass/help-text-*.png`.

## Stage 16: the carrier's side of matching

- **Report from the team:** after posting a journey, "See matches" took the
  carrier to the Matches page, which lists carriers for a sender's parcel. A
  carrier has no use for a list of other carriers.
- **Cause:** a gap in the design, not a bug. The Matches page was built as
  the sender's view (as the proposal describes it), and nothing showed the
  same matching from the carrier's side.
- **Change:** the Carry page has a new "Parcels for your journey" section
  (in `src/pages/Carrier.jsx`). For a chosen journey it shows requests
  senders have already sent, the waiting parcels that pass all four rules
  (with the fee and how much spare space each uses), and the parcels that do
  not fit, with the rule that failed. After posting a journey, the button now
  reads "See parcels for this journey".
- **New action, "Offer to carry":** the carrier can start a delivery from
  their side. It creates the same delivery record as a sender's request, with
  the carrier already marked as accepted; the sender must still accept before
  the fee moves into escrow. This is an addition to the proposal, which only
  describes the sender starting a match. The shared code is in
  `src/lib/delivery.js`.
- **Unchanged:** the four rules and the score. The carrier view uses the same
  rule checks as the Matches page.
- **Checked in the browser:** the offer path (sender still has to accept,
  then PKR 500 is held), a sender's request appearing under "waiting for your
  answer", and a newly posted Quetta to Karachi journey showing the waiting
  parcel on that route. No sideways scrolling at phone width. All 8 tests
  re-run: 8 of 8 passed.
- **Follow-up:** the journey list showed every carrier's open journeys.
  It now shows only the journeys of the carrier chosen under "Posting as",
  which is how it would work with real accounts. Imran Qureshi, a sample
  carrier, was added to the "Posting as" list so his journey can be viewed.
  Checked for four carriers, after posting a second journey, and through the
  "Offer to carry" path. All 8 tests re-run: 8 of 8 passed.

## Stage 17: simulated sign-in

A team idea, kept inside the proposal's limits: the proposal says users
"choose a Sender or Carrier profile instead of a full login", and lists real
login as future work. So this is a profile picker, not a login.

- **"Signed in as" picker** (`src/lib/profile.js`, shown under the header on
  every page): choose one of the fictional senders or carriers. No passwords,
  no real accounts; the choice is remembered in the browser.
- **Send and Carry** use the signed-in person, so their "Posting as" fields
  are gone. Opening a page with the wrong role shows a notice with a button
  to switch (`src/components/RoleNotice.jsx`).
- **Delivery:** each person can only accept (or decline) as themselves. The
  other person's row offers a "Switch to ..." button. Someone not involved in
  the delivery sees no accept buttons.
- **Home:** "I am a sender / carrier" also signs you in with that role.
- **Not restricted:** entering the pickup and delivery codes, the Matches
  page, and the Admin page work for any profile.
- **Tests:** `tests/run-tests.cjs` now switches to the carrier before
  accepting on their side. All 8 tests pass.
- **Also in this change:** the blank space beside the route map on the Send
  page is gone (the four route and parcel fields now stack beside the map).

**How to undo the sign-in.** It is one commit, `d633586` ("Preview: simulated
sign-in with demo profiles"). Reverting that commit brings back the "Posting
as" fields and the two accept buttons, and keeps the Send page layout fix.
This was tried before release: with the commit reverted, the app built and
all 8 tests passed. On GitHub, the pull request's own "Revert" button would
undo the layout fix as well, so revert the single commit instead.

## Stage 18: AI parcel check

**Why:** the marking criteria include emerging technology, and the app had no
AI anywhere. The matching engine stays rule-based on purpose and was not
touched.

**What was built**
- `src/lib/aiCheck.js`: sends the sender's item description to a new Make.com
  webhook (which asks an AI model) and reads the answer: a suggested item
  type and a "possibly prohibited" flag with a one-line reason. The reply is
  checked before it is trusted: the type must be one of our item types, the
  flag must be a clear yes or no, and the reason is cut to one line.
- **Fallback:** with no AI address, no answer within 8 seconds, or an
  unusable reply, a keyword check runs instead and is labelled
  "Offline check (not AI)".
- **Send page:** a "Describe your item" field, a "Check with AI" button and a
  suggestion card. The sender still chooses the item type (a "Use this type"
  button applies the suggestion) and still ticks the checklist. Editing the
  description clears the old answer.
- **Admin page:** a "Possibly prohibited items" section. A flagged shipment
  that is posted appears there with its description, the reason and the
  source, and a person chooses Allow or Cancel request.
- **Settings:** `VITE_AI_WEBHOOK_URL` in `.env.example` and the deploy
  workflow (from a repository secret), the same way as `VITE_WEBHOOK_URL`.
  No API key is in the app.
- **Logging:** each check goes through `src/lib/webhook.js` as
  `event = "ai_check"`. Three columns were added at the END of the fixed
  column list (`aiDescription`, `aiReason`, `aiSource`), so the first 21 keep
  their order.

**Decisions (approved by the team before coding)**
- A flag does not block the shipment. It still posts and matches, because the
  AI can be wrong and no new status was to be added; a person decides on the
  Admin page.
- Provider: Google Gemini through Google AI Studio's free tier, called from
  Make.com.
- Not changed: the four rules, scores, pricing, statuses, the design style,
  the simulated sign-in and tests 1 to 8.

**Tests:** four added to `tests/run-tests.cjs` (9 normal item, 10 fragile
item, 11 prohibited item, 12 offline fallback). All 12 pass. Tests 9 to 11
use a stand-in that returns fixed replies, so they prove the app handles an
AI answer correctly; they do not test the real model. A test build
(`npm run build:e2e`, settings in `.env.e2e`) points the app at the stand-in
address and keeps test runs from writing to the real Google Sheet.

**Errors hit and fixes**
- **"Fresh mangoes" was suggested as a small parcel** by the offline check.
  Cause: the keyword match allowed a plural ending in "s" but not "es", so
  "mango" did not match "mangoes". Fixed the pattern and re-checked eleven
  descriptions.
- **The Admin section was first titled "Possibly prohibited (AI check)"**,
  which was wrong when the flag came from the offline keyword check. Renamed
  to "Possibly prohibited items"; each row shows its source.
- **Request format changed before release.** The first version sent JSON,
  which makes browsers ask the server for permission first. It now sends a
  plain form field, which browsers send directly, so there is less to get
  right on the Make.com side.

**Not verified at release**
- The free AI allowance: it is small and changes, and current limits were not
  available from an official source when this was written.
- Whether Make.com's webhook response is readable by the browser without the
  `Access-Control-Allow-Origin` header; the setup adds it, so this was never
  tried without it.

**Confirmed with the real AI (17 Nov 2026).** The team built the Make.com
scenario (Custom webhook → Google Gemini AI "Generate a response" → Webhook
response) and ran a check on the Send page with the app on a PC. For
"2 glass vases" the card showed "AI suggestion", suggested Fragile item, no
prohibited item, with Gemini's own reason ("Glass items are fragile and
permitted for delivery.").

**Confirmed on the live site (17 Nov 2026)**, after adding the
`VITE_AI_WEBHOOK_URL` repository secret and redeploying:

| Description | AI suggestion | Flag | Right? |
|---|---|---|---|
| 2 glass vases | Fragile item | Not prohibited | Yes |
| a box of fireworks | Bulky item | Possibly prohibited: "classified as explosives and hazardous materials" | Flag yes, type no |
| pair of shoes | Small parcel | Not prohibited | Yes |

The fireworks shipment, once posted, appeared on the Admin page under
"Possibly prohibited items" with its description and Gemini's reason. The
"Bulky item" suggestion for a small box of fireworks is a real example of the
AI being wrong; the sender still chooses the item type, and a person reviews
the flag. The first live attempt showed "Offline check (not AI)" because the
browser was still showing the version from before the redeploy; a hard
refresh fixed it.

**Problems hit while setting up Make.com, and fixes**
- **Locked out of the original Make account.** Signing in only showed a new,
  empty organisation in the EU1 region ("You do not have access to this
  zone"), while the existing logging scenario lives in the US2 region. That
  scenario kept running and writing to the Google Sheet, so it was left as
  it was. The AI scenario was built in the EU1 organisation instead; the app
  does not mind the two webhooks being in different regions. Until access to
  US2 is restored, the three new Sheet columns cannot be mapped, so
  `ai_check` rows are logged without the description, reason and source.
- **The Gemini module needs the description as a Message.** With the prompt
  only in "System Instructions", Make reported "Messages: Field must not be
  empty". Fix: rules in System Instructions, the item description alone as
  the user Message. Keeping the two apart also makes it harder to trick the
  AI with instructions typed into the description box.
- **Body mapped to the whole result.** The Webhook response first sent
  Gemini's full result bundle, which the app cannot read. Fix: map only
  **Result** (the text answer).
- **Gemini was too slow.** With Gemini 3.8 Flash, a run was still working
  after 17 seconds, well past the app's 8-second wait, so the app always
  used the offline check, and the run was later stopped
  (ExecutionInterruptedError). Testing with "Run once" added to the
  confusion; the scenario has to be switched ON.
- **Wrong model picked.** `gemini-3.8-flash-lite-tts` is a text-to-speech
  model and rejected the request ("[400] Thinking level is not supported for
  this model"). Fix: the plain Gemini 3.8 Flash-Lite model, with the
  thinking settings left empty. It answers within the 8-second limit.

**Known limits:** the AI can be wrong; the offline check is a crude keyword
search (for example it flags "wine glasses"); descriptions are sent to
Make.com, the AI provider and the Google Sheet; the AI webhook address is
public.

## Stage 19: motion on state changes

Built with the `animate` and `choreograph` skills (Emil Kowalski's design
skills). Only things that change move; pages, typing and data the user is
reading stay still. Curves come from the existing `--ease-out` and
`--ease-in-out` tokens, and every animation is under 300 ms.

| Where | What moves | Why |
|---|---|---|
| Delivery | The amber and green road slides to its new stop (clip-path, 300 ms); the new step card rises in (240 ms); the message fades in; the escrow badge colour fades | Shows which step just happened |
| Delivery, when paid | The last stop settles in as the road arrives (the one small celebration) | Marks the end of the delivery |
| Matches | Ranked carriers arrive best first with shrinking gaps (0, 50, 90, 120 ms); the best match rises furthest; not-eligible carriers stay still | The order reinforces the ranking |
| Matches | "See details" opens smoothly (browsers that support it) | Avoids a jump |
| Send | Each AI answer arrives as a new card from just under the button | Shows a new answer arrived |
| Admin | After Allow or Cancel, the row fades while the rows below slide up (view transitions, recent Chrome-based browsers) | Shows where the row went |

- **Reduced motion:** nothing moves or slides; things only fade.
- **New file:** `src/lib/motion.js` (view-transition helper); the rest is in
  `src/index.css` and small class changes on the pages.
- **Error and fix:** test 11 failed after the change because the Admin row now
  leaves a frame later (the view transition applies the change on the next
  frame). Checked in the browser that the row is gone within 50 ms and the
  decision is saved at once, then made the test wait up to 2 seconds for the
  row to leave. All 12 tests pass.
- **Not checked:** how it feels on a real phone; the Admin sliding and smooth
  "See details" fall back to an instant change in browsers without support.

## Stage 20: Impeccable audit fixes

The Impeccable audit scored the live site 16/20. Its five follow-up commands
were run in order:

- **colorize (contrast):** the red text on the red "failed rule" card went from
  4.46:1 to 4.97:1 (`--color-fail` now `#B83228`). The faint white notes on the
  green band (4.45:1 light, 3.75:1 dark) now use a new solid token,
  `--color-on-brand-soft`, at 4.5:1 or better in both themes. Placeholders use
  the muted colour.
- **harden (markup):** the price comparison was a `<dl>` with invalid children;
  it is now a list. The "Signed in as" bar is now a labelled `<aside>` so it
  sits inside a landmark.
- **adapt (tap targets):** the theme switch, profile picker, logo, the "See
  details" and "How the score is calculated" toggles and "Use this type" are
  now at least 44px tall.
- **typeset:** headings use balanced line breaks, paragraphs avoid one-word
  last lines, and page intros are capped at 65 characters a line.
- **polish:** the desktop nav tab had a thick bottom border on a rounded box;
  the current page now shows a short amber bar under its name instead.

Checks: axe-core finds no issues on all 7 pages in both themes; keyboard focus
is still visible; the Impeccable detector reports one finding (the big Home
headline, kept on purpose). The only control under 44px is the 24px checkbox,
whose whole 48px label row is clickable. All 12 tests pass.

## Stage 21: slower animations

- **Feedback:** after turning Windows animation effects back on, the motion
  felt a little fast.
- **Change:** every entrance and state-change animation now takes about 1.5
  times as long (for example a card rising in: 240 to 360 ms; the delivery
  road filling: 300 to 450 ms; the Home routes drawing: 1.1 to 1.5 s), and
  the gaps between staggered pieces grew by the same amount. Hover and press
  reactions on buttons and cards were left quick on purpose.
- **Checked:** all 12 tests pass. Reduced-motion users still get fades only.

## Stage 22: five more animations

Picked from a list of places where motion helps someone understand what just
happened (and a list of places left still on purpose: typing the weight, the
menus, the profile picker, Dashboard data). Shown as a preview video first.

- **Wrong code shakes (Delivery):** the code box shakes side to side for
  0.4 s after a wrong pickup or delivery code (`shake` in `src/lib/motion.js`,
  played with `element.animate()` so it runs again on every wrong try).
- **Price bars fill (Home):** the bars in "What it costs" fill from the left
  when the band scrolls into view; the courier bar first, then RaastaShare
  stopping at half (`useSeenOnce` hook, `clip-path`).
- **Success tick:** a green circle pops in and a check mark draws itself next
  to "Delivered and paid" (only right after the correct code) and "Journey
  posted" (`src/components/SuccessTick.jsx`).
- **"How it works" lights up (Home):** the road starts grey and turns green
  stop by stop, each stop lighting up as the road reaches it; downwards on
  phones.
- **Page fade:** moving between pages, the old page fades out (180 ms, with a
  slight blur) as the new one fades in (260 ms), using a view transition.
- **Design review (emil-design-eng):** the tick and the unlit stops start at
  90% size instead of 60% / 80% ("nothing appears from nothing"); the old page
  leaves faster than the new one arrives and blurs a little so two pages never
  show at once; the shake uses even timing because its shrinking steps already
  slow it down.
- **Less motion:** finished pictures straight away, no shake, the tick fades in,
  pages change at once.
- **Test change:** test 11 counted the Admin list before the page fade ended;
  it now waits until the Admin page is showing. All 12 tests pass.

## Stage 23: records scenario moves to Make.com EU1

- **Problem:** the match email read "Islamabad toLahore, will be carried
  byUsman Tariq. PKR 500 held in Held in escrow." The text lives in the US2
  Make.com scenario, and Make support confirmed the US2 organization belongs
  to another email we can no longer reach.
- **Decision:** rebuild the records scenario (webhook → router → Google Sheets
  row + match email) in the EU1 account, which also holds the AI check, and
  point `VITE_WEBHOOK_URL` at it. The US2 scenario simply stops receiving data.
  The Sheet and the Looker Studio dashboard stay the same.
- **App change:** every record now also carries `emailText`, the finished
  sentence for a match ("Ayesha Khan's 5 kg parcel from Islamabad to Lahore
  will be carried by Bilal Ahmed. PKR 500 is now held in escrow until delivery
  is confirmed."), empty for other events. The Gmail module inserts only this
  one field, so no spaces can go missing between pieces. It is not a Sheet
  column; the 24 Sheet columns are unchanged.
- **Checked:** the sentence is built correctly and is empty for other events;
  all 12 tests pass.

## Stage 24: assumptions in the README

- The nine assumptions listed near the top of this log are now also in the
  README under "Matching rules → Assumptions", and in the proposal updates.
- Two were reworded to match the app as it is now: #5 (both sides accept by
  switching profile with the "Signed in as" picker, added in Stage 17) and #8
  (the admin can also allow or cancel AI-flagged items, added in Stage 18).

## Stage 25: fixes from the stress test, phone, UX and code reviews

Four reviews ran first and changed nothing: a worst-case data stress test
(break-ui: long Pakistani names, an Urdu name, 30 carriers on one route,
0.5 to 199.5 kg parcels, empty / one / 1,000-record states), a phone review
(mobile-native), an Impeccable UX critique (two separate reviewers: 25/40, and
the detector found only the deliberate large Home headline) and a code and
security review. The team chose all four groups of fixes below.

- **Bugs**
  - Journeys that have already departed are no longer offered
    (`isAvailable` in `src/lib/matching.js`); the four rules are unchanged.
  - Only the carrier can enter the pickup and delivery codes; others see
    "Switch to <carrier>".
  - Limits: parcels 0.5 to 200 kg, car or van spare up to 500 kg.
  - A double tap on "Post shipment" posts once.
  - The Request button shows the carrier's full name ("Request Ch." before).
  - Dashboard: "—" instead of "0 ms" / "0%" with no data; parcels above the
    courier price count as no saving, not a negative one.
- **Money and clarity**
  - "Report a problem" opens a short form: choose what went wrong, then
    "Freeze payment and report" (one tap froze the money before). The chosen
    reason is saved.
  - The Delivery tracker names unfinished steps as things to do ("Accept",
    "Pick up", "Deliver", "Pay"); done steps keep "Accepted", "Picked up"...
  - If the parcel check suggested another item type, "Post shipment" asks
    which to use. A note explains the 8-second wait and the keyword fallback.
- **Phone**
  - Link-style buttons get the same hover and press effects as buttons
    (`enabled:` never matched links).
  - Hover colours only with a mouse; no grey tap flash; long-press does not
    select button text; taps answer at once (`touch-action: manipulation`).
  - Safe-area padding (`viewport-fit=cover`) for the tab bar and edges;
    `min-h-dvh`; the status-bar colour follows the light/dark theme.
- **Guidance and ending**
  - A "Next: ..." line on Delivery says who acts next.
  - The sender can withdraw a request before both have accepted (the request
    is removed; no money has moved).
  - The "Delivered and paid" card ends with what each person got.
  - Matches shows the first 5 carriers, then "Show all N".
- **Checked**
  - All 12 tests pass.
  - 19 browser checks of the new behaviour pass.
  - The stress test re-run flags nothing.
  - axe is clean on all pages in both themes.
- **Not changed**
  - Rules, scores, pricing, statuses, design style and sign-in.
- **Left for later**
  - Urdu names inside English sentences (`<bdi>`).
  - Identical-looking picker options.
  - A limit on wrong-code attempts.
  - Rounding prices for odd weights.
- **Make.com: tried and reverted**
  - The security review suggested Value input option = Raw on the Google
    Sheets module, so text starting with "=" could never run as a formula.
  - In testing, Raw stored every value as text ("500" as a word, not a
    number). Looker showed Price as null and left that delivery out of
    Cost saved.
  - Switched back to "User entered", and the team cleared the Sheet; the
    dashboard reads numbers again (1 shipment, 1 match, PKR 500 saved).
  - The formula risk is accepted for the prototype: the Sheet holds only
    fictional demo data. Create a new webhook address after the
    presentation.

## Stage 26: design review with every design skill

Reviews first, no changes: frontend-design, taste-skill, apple-design,
dataviz, design-system, ux-copy and emil-design-eng; the Impeccable critique
and the accessibility checks from Stage 25 were reused. The team chose all of
the following.

- **Dashboard** (dataviz, frontend-design)
  - "Parcels by status" uses each status's badge as its label and colours
    its bar by family: green done, amber waiting, red needs a person.
    Ordered as a parcel moves, then the problem states (all green before).
  - Spare capacity has a bar with the 40–60% target band marked and a
    verdict ("Within the target").
  - Matching time is put in context ("well inside the 1-minute target").
  - New "Recent deliveries": the four newest, each a small road card linking
    to the delivery.
- **One vocabulary** (ux-copy, design-system)
  - "Parcel" on screen ("Post a parcel", "Post parcel", the "Parcel"
    picker). Dashboard metric names stay as in the proposal and Looker.
  - Escrow is explained in plain words on Send and Delivery.
  - Wrong-code messages say what to do next.
  - The Matches intro is shorter.
- **Send page** (apple-design: grouping and inline validation)
  - Each error appears under its own field, with a red border
    (`aria-invalid`, `aria-describedby`); the price box only says "Check
    the field marked in red".
  - The route map uses its full column, with larger city names.
  - The check's suggestion also appears under Item type, with "Use
    Fragile item".
- **Home** (taste-skill: one hard fact)
  - One fact under the intro: "Islamabad to Lahore, 5 kg: PKR 500 instead
    of about PKR 1,000 by courier."
  - A "Best match" card over the map was previewed and removed at the
    team's request; the map stays the only picture.
- **System** (design-system, apple-design, emil-design-eng)
  - Shadow tokens (`--shadow-rest`, `--shadow-lift`) and one `.card-link`
    style: only clickable cards rest on a shadow and lift on hover.
  - `--color-on-hold` replaces a hard-coded colour; the inline easing uses
    `var(--ease-out)`.
  - h1 tracking is -0.01em.
  - Light/dark cross-fades for 300 ms (instant with reduced motion).
- **Checked**
  - All 12 tests pass; 19 browser checks of the Stage 25 fixes pass.
  - axe is clean on all pages in both themes; no page errors.
- **Not changed**
  - Rules, scores, pricing, statuses, sign-in and the brand style.

## Stage 27: the remaining review items

- **Urdu names in sentences.** `isolate()` in `src/lib/format.js` wraps a name
  in invisible Unicode isolate marks (the text form of `<bdi>`), so a
  right-to-left name no longer pulls the full stop or nearby words to the
  wrong side. Used wherever a name sits inside a sentence (Admin, Delivery,
  Carry, Dashboard). Not used inside picker options, which the phone draws
  itself.
- **Pickers that looked alike.** The Matches and Delivery pickers add the
  sender and the date and time, e.g. "Islamabad to Lahore, 1.5 kg, Ayesha
  Khan, 18 Nov, 10:16 am (Disputed)" (`formatShort`).
- **Wrong delivery codes are limited to 3** (`MAX_CODE_TRIES`). The message
  counts down ("1 try left") and the Escrow panel shows "2 of 3". On the third
  wrong code the delivery becomes Disputed with the payment frozen, the reason
  "3 wrong delivery codes were entered" goes to Admin, and a `dispute` record
  is logged. No new statuses.
- **Weights in 0.5 kg steps.** 1.27 kg shows "Use steps of 0.5 kg, for example
  1 or 1.5." under the field, so every price is whole rupees. The pricing
  formula is unchanged.
- **Checked**
  - All 12 tests pass (test 7 now reads "2 tries left").
  - 9 new browser checks pass, and the 19 earlier checks still pass.
  - axe is clean; no page errors.
- README assumptions #11 and #13 updated.

## Stage 28: Dashboard delivery cards

- Each road on "Recent deliveries" matches its status badge and fills as far
  as the parcel has got: about a third awaiting pickup, two thirds in transit,
  full when delivered. A disputed delivery is fully red, so it no longer looks
  like a finished trip.
- The two cards in a row are the same height.
- "1-minute" uses a non-breaking hyphen, so it no longer splits across lines.
- "Total shipments" stays as it is, matching the proposal and Looker.

## Stage 29: package updates

- `npm install` reports 5 "high" warnings. They are all one advisory in
  `picomatch` (slow pattern matching on crafted file patterns), reached only
  through the build tool Vite. None of these packages are in the published
  site, and Vite only reads the project's own files.
- `npm audit fix --force` was not used: it would downgrade Vite 8 to 6.2.7,
  which the Tailwind and React build setup does not support.
- `npm update` applied small patch releases (Vite 8.3.7 to 8.3.8 and others).
  The build works and all 12 tests pass. The warning stays until Vite ships a
  fixed release; run `npm update` again then.

## Stage 30: sample data stays current

- **Problem:** the sample journeys are dated from the day the data was created
  ("tomorrow 8 am"). A day later they had departed, so without pressing
  "Reset demo data" the demo parcel found no carriers.
- **Fix:** `refreshSampleDates` in `src/lib/storage.js` runs when the app
  opens. If the sample was made on an earlier day, sample departures and
  deadlines move forward by whole days, and sample timestamps ("posted 3
  hours ago", "delivered 20 hours ago") move by the exact time that has
  passed. Records the user created keep their real dates. Opening the app
  again the same day changes nothing.
- **Checked**
  - A simulated visit two days later: the demo parcel finds its 3 carriers,
    the flagged parcel is still about 3 hours old, the user's own parcel is
    unchanged.
  - All 12 tests and 19 browser checks pass.
- **Live site check (same day):**
  - The full journey works on desktop and phone with Make blocked.
  - Lighthouse scores 99–100 on performance, accessibility, best practices
    and SEO.

## Stage 31: fixes from the second code review

A review of all code changed since Stage 22 found six issues. All are fixed:

- **The problem form no longer carries over.** It belongs to one delivery
  (`reportingFor` holds that delivery's id). Before, opening it on one
  delivery and switching the picker left it open on the other delivery,
  with the reason still chosen.
- **"Carriers found" stays true.** When the app opens, `settleExpired` in
  `src/lib/storage.js` moves a parcel whose carriers have all left back to
  "Unmatched – Retrying", so the 2-hour admin flag applies to it.
- **Requests on departed journeys expire.** A request still waiting for both
  to accept when the carrier's departure time passes is closed as declined
  (`expired: true`, no money moved). That carrier is not offered again, and
  the parcel goes back to matching. The page says "Request expired", and the
  sync log notes it on this device only (no new Sheet event). Accepting a
  departed journey is also blocked on the Delivery page.
- **Quick navigation no longer cuts a page fade short.** Only the newest view
  transition clears the fade marker.
- **The same-city error marks From as well as To.**
- **Withdrawing a request is recorded in the sync log.** If the carrier had
  already accepted, that carrier is not offered the parcel again.
- **Checked**
  - 9 browser checks of these fixes pass.
  - All 12 tests, 19 earlier checks and the stale-data simulation pass.
  - axe is clean.

## Stage 32: less "generated", more travel (after Hyer)

The team felt the site looked AI-made. Award-winning sites from Adobe's list
were reviewed; Hyer (private aviation, flyhyer.com) was the team's favourite.
From it we took four ideas:

- **City codes.** The luggage-tag codes ISB, RWP, LHE, KHI, PEW, LYP, MUX and
  UET are the short route labels (`CITY_CODES`, `RouteCodes`), large, with the
  full city name small underneath. They are used on Matches, Carry and
  Delivery, the Dashboard delivery cards, the Admin rows and the Home fact
  line. Display only: the matching rules still compare the city names.
- **Parcel pass.** The pickup and delivery codes are shown as a boarding-pass
  style ticket (`ParcelPass`): the trip on green above a tear line, the code
  below. The Home page shows the pass on a phone ("Codes, not phone calls"),
  using the demo parcel and an example code.
- **Fewer cards.** Home's two choices are plain rows between thin lines (no
  icon circles or boxes). The Dashboard metrics sit in one strip divided by
  lines, and its sections are open. Admin lists are divided rows. Clickable
  cards, forms and the Matches carrier cards stay as cards.
- **A smaller palette.** White page, near-black text (#0B1A13), motorway green
  for big blocks and actions, amber only for money held or waiting. The dark
  theme follows the same idea.
- **Checked**
  - All 12 tests, 19 earlier checks and 9 code-review checks pass.
  - axe is clean in both themes; the pass's white-on-green text is 6.6:1
    (light) and 5.3:1 (dark).
- **Not changed:** rules, scores, pricing, statuses and sign-in.

## Stage 33: review of the redesign

A code review and a Playwright CLI walkthrough checked Stage 32. The full
flow (pass at pickup and delivery, Dashboard, Admin, dark mode) worked with
no console errors. The review found five issues, all fixed:

- **Grey panels returned.** With the page now white, panels that used the
  page colour vanished (the accept rows, the "only the carrier" box, the Send
  map backdrop, disabled buttons). They now use `--color-sunk`, a light grey
  in light mode and a deeper shade in dark mode.
- **Tablet Dashboard.** The two metric columns get a dividing line at tablet
  width too.
- **Admin's import** is back with the other imports.
- **Screen readers.** The Home fact line reads "Islamabad to Lahore" instead
  of "ISB right arrow LHE".
- **Home phone pass.** The sample data for it is worked out once, not on
  every redraw.
- **Checked:** all 12 tests, 19 + 9 earlier checks, axe clean, no console
  errors.

## Stage 34: real screens and real photos on Home

From the website examples the team liked (Superlist, Hyer, Nakashima):

- **Numbered steps.** "How it works" is now three steps, "01 / Submit",
  "02 / Accept", "03 / Verify". Each step sits beside a phone showing the real
  screen: the Send form, the ranked carriers, and the parcel pass. The
  separate "Codes, not phone calls" section became step 03. The screenshots
  come in a light and a dark copy, and CSS shows the one for the current theme.
  They need retaking if the Send or Matches page changes.
- **Real photos.** Two freely licensed Wikimedia Commons photos: travellers at
  the Daewoo terminal in Bahawalpur ("Already on the road"), and the M-2 near
  Islamabad behind the closing section. Each photo has a credit line on the
  page and in the README. They add about 215 KB.
- **Removed:** the "How it works" road animation and its CSS.
- **Checked:** all 12 tests pass, axe is clean in both themes, and there are
  no console errors.
- **Not changed:** rules, scores, pricing, statuses and sign-in.
- **Follow-up: smaller phones.** On laptop and desktop screens the step phones
  are 20% smaller (16rem wide), so each step fits on a 1366×768 screen. On a
  narrow pass, the "Pickup pass" label moves under the RaastaShare name
  instead of running into it. All 12 tests still pass.

## Stage 35: motion borrowed from the example sites

Playwright recorded how Hyer, Superlist, Frans Hals, Nakashima, Simply
Chocolate, NOWNESS, RCA and Unseen move (libraries, durations, easing, frame
bursts). The calm sites use one gentle effect everywhere. RaastaShare now has:

- **Step reveal (Hyer).** Each "How it works" step fades in and rises 24px the
  first time it scrolls into view, text first and its phone 150ms later
  (600ms).
- **Departure-board code (step 03).** The example code's digits roll up to
  4827 one after another once the phone has arrived. Only on the Home
  example. The Delivery page shows its codes as plain text, as the tests
  expect.
- **Photo fade (Nakashima).** The two Home photos fade in once they have loaded
  (600ms). The closing panel is dark before its photo arrives, so the white
  text is always readable.
- **Phone header (Simply Chocolate).** On phones the green header now stays at
  the top, slides away while scrolling down and returns when scrolling up. It
  never hides while something inside it has keyboard focus.
- **Reduced motion:** every one of these shows the final state at once.
- **Left out on purpose:** loading screens, custom cursors, letter-by-letter
  text and smooth-scroll libraries (RCA, Unseen).
- **Checked:** all 12 tests pass, axe is clean in both themes, and there are no
  console errors.

## Stage 36: no tiny ALL CAPS labels

From a reel the team shared ("20 niche UI tricks to fix an AI slop website").
RaastaShare already avoided 15 of the 20. This stage fixes trick 16: small,
widely spaced ALL CAPS labels read as templated.

- **Home steps:** "01 / SUBMIT" is now "01 Submit": the number in grey and
  the name in green, at a readable size, in normal case.
- **Parcel pass:** the labels read "Sender", "Carrier", "Parcel", "Departs"
  instead of SENDER, CARRIER, PARCEL, DEPARTS (Home example and Delivery
  page).
- **Checked:** all 12 tests pass and axe is clean in both themes.
- **Still open from the reel:** one main button in the closing panel, fewer
  pill shapes on carrier cards, and rounding the hero headline sizes onto the
  4px grid.

## Stage 37: a menu for each role

The team asked whether senders and carriers should be separate. In the real
product they would be (separate apps, carrier identity checks). That is
future work, and the proposal keeps sign-in simulated, so a password screen
would be security for show only. Instead, the one app now feels like two:

- **Menu by role.** A sender sees Send, Matches and Delivery. A carrier sees
  Carry and Delivery. Admin and Dashboard follow after a thin divider as the
  team pages, on desktop and in the phone tab bar.
- **"Sender view" / "Carrier view"** on the "Signed in as" bar, so an
  audience always knows which side is on screen.
- **Nothing is locked.** Every page still opens from a link (the tests and the
  demo rely on this), and the Send and Carry pages already explain what to do
  if the wrong person opens them.
- **Checked:** all 12 tests pass, axe is clean in both themes, and there are no
  console errors.

## Stage 38: say plainly what happens to data

From a second reel ("20 things to have Claude do so your app doesn't get
sued"). Most items are for real businesses, and RaastaShare already passed
them: no cookies or tracking, self-hosted fonts, no dark patterns or hidden
fees, licensed photos and fonts, alt text and contrast. Four needed work:

- **"About this demo" page** (`#/about`, linked from every footer): whose
  project it is, that people, trips, codes and payments are fictional, what
  stays in the browser, what is sent to Make.com, the Google Sheet, the team
  email and Gemini, and how to remove it ("Reset demo data", or ask the team
  through the course to remove something from the Sheet). No email address
  is published.
- **AI box wording:** it now also says the description is saved in the
  project's Google Sheet, with a "What we keep" link.
- **Estimates labelled:** the PKR 1,000 courier price and the "about eight
  steps" are marked as our estimates on Home, Matches, Delivery and the
  Dashboard.
- **Checked:** all 12 tests pass, and axe is clean in both themes (the About
  page included).

## Stage 39: "cargo label" redesign

Brief: redesign only the look so it does not read as AI-generated, using a
60-30-10 colour scheme and the feel of a practical Pakistani logistics brand
(bus terminal signs, cargo labels), with strong plain type and left-aligned
layouts. Three options were previewed with screenshots (Terminal board, Cargo
label, Motorway + truck art), and the team chose **Cargo label**.

- **Colour, 60-30-10.** 60%: kraft paper `#E2D3B6` for the page. 30%: label
  black `#1C1A17` for the header, buttons, price band, parcel pass and photo
  panel. 10%: "fragile tape" red `#D7261E` for the saving badge, money held,
  the current page and focus rings. Errors and disputes use a darker oxblood
  `#7A1810`, so they are not confused with the accent.
- **Dark mode:** a black label with kraft-coloured printing. Bars, routes and
  map lines use the ink colour, so they stay visible in both themes.
- **Type:** IBM Plex Sans Condensed for headings and IBM Plex Sans for text
  (SIL Open Font License, bundled with the site). Barlow and the preview-only
  Archivo were removed from `package.json`.
- **Shape:** nearly square corners (3–4px), like a printed label.
- **Layout:** the closing panel is left-aligned, and the "Already on the
  road" panel uses the 30% colour.
- **Also updated:** the "How it works" phone screenshots were retaken in the
  new style, and photo credit links are underlined (they need to stand out
  on the black panel).
- **Not changed:** logic, data, webhooks, the AI check, rules, pricing,
  statuses, sign-in and tests.
- **Checked:** all 12 tests pass, axe is clean on all 8 pages in both themes,
  and there are no console errors.

## Stage 40: motion polish (design-engineering review)

A review of every animation and press effect, following Emil Kowalski's
design-engineering advice: animate only what helps, keep frequent actions
fast, and keep moving parts in step. Eight small fixes:

- **Changing pages:** the fade is shorter (150ms instead of 260ms), and
  Back/Forward now change at once. People change pages all the time, and
  the page cannot be clicked while it fades (`src/lib/navigation.js`).
- **Home intro:** it plays on the first visit only. Coming back to Home (in
  the same tab) shows the finished map at once, instead of waiting about 4.7
  seconds for the parcel again.
- **Home headline:** each line rises in 500ms instead of 700ms, with gaps that
  get shorter (0, 60, 110, 150ms), so it reads as one movement.
- **Cards:** the border colour now changes together with the lift on hover.
- **"See details":** the panel and its arrow both take 250ms on the same
  curve (before: 320ms and 200ms).
- **Final stop:** the "paid" stop settles in from 90% size instead of 80%.
- **Buttons:** the press uses `scale`, the same as cards.
- **Checklist and problem choices:** they now darken when tapped, so a phone
  shows the tap (before, only a mouse hover did).
- **Not changed:** logic, data, webhooks, the AI check and tests. Reduced
  motion still turns movement off.
- **Checked:** all 12 tests pass. Playwright confirmed Back no longer fades and
  that nothing is still animating 0.3 seconds after returning to Home.

## Stage 41: PostHog, honestly

Pull request #38 (from another session) switched PostHog on for the live
site. A check of the live site found it set two cookies, while the About page
still said "no cookies, no tracking and no analytics".

- **No cookies:** PostHog keeps its anonymous visitor ID in local storage
  (`persistence: 'localStorage'`).
- **Less collected:** "Do Not Track" and "Global Privacy Control" are respected; session replay (screen
  recording) and surveys are off. Only events, page views and errors are sent.
- **About page:** a new "Usage statistics" section says what goes to PostHog
  (EU), that demo people are "demo profile 1–10", and that nothing typed is
  sent. The old "no tracking and no analytics" line is gone.
- **Teammates:** with no PostHog key, `npm run dev` now shows a warning and
  leaves PostHog off, instead of stopping with an error.
- **README:** a "PostHog usage statistics" setup section, and the 23 November
  report is corrected.
- **Checked:** all 12 tests pass. A build with a test key sets no cookies
  (the old setup set two). In PostHog's own code, `respect_dnt` treats
  "Do Not Track" and "Global Privacy Control" as opted out, so nothing is
  captured for those visitors.

## Stage 42: Apple design pass (parcel pass, badges, success tick)

Reviewed with Apple's design guidance (WWDC *Designing Fluid Interfaces* and
*The Details of UI Typography*, translated for the web).

- **Parcel pass: real notches.** The two notches were cream circles drawn on
  top of the pass, so on the Home page (kraft background) they looked like
  bumps. They are now holes cut with a CSS mask, so any background shows
  through.
- **Parcel pass: depth.** A two-layer drop-shadow (a tight edge shadow and a
  soft one underneath) follows the cut shape, so the pass reads as a thin
  paper ticket on the page. Dark mode uses a faint light top edge instead,
  and "more contrast" mode swaps the shadow for a solid outline.
- **Parcel pass: type.** Small labels get +0.01em letter spacing and tight
  line height; values use snug line height. The code uses equal-width
  digits and 0.12em spacing (was 0.2em) so it reads digit by digit without
  drifting apart.
- **Status badges.** One line, tight line height, +0.01em letter spacing and
  equal-width digits, so every badge is the same height. They stay flat like
  a stamp, with no shadow.
- **Press states.** None added. The pass and the badges cannot be pressed,
  and only things that act when pressed should answer a press.
- **Success tick.**
  - The circle grows from 60% on a critically damped spring: Apple's default
    of damping 1 and response 0.35s, written as a CSS `linear()` curve, with
    no bounce.
  - The check mark draws in 260ms once the circle is about 90% there, and it
    is done at about 0.6s (was 0.75s).
  - On that same frame, phones that support web vibration give two light taps
    (iPhones ignore web vibration).
  - With reduced motion, the tick fades in over 200ms and the taps come as the
    fade ends.
- **Not changed:** logic, data, webhooks, the AI check and tests.
- **Checked:** all 12 tests pass, and axe is clean on all 8 pages in both
  themes. Playwright measured the tick: the check finished at 596ms and the
  vibration fired at 597ms; with reduced motion, both came at 251ms.

## Stage 43: Apple design fixes (Send page, type scale, materials)

The fixes from the Stage 42 reviews.

**Send page**
- **Mistakes show up as you go.** Each field is checked when you leave it, and
  the city lists are checked as soon as they change. Before, problems only
  appeared after "Post parcel", which stays disabled until the checklist is
  done. The rules and messages are the same; a fixed field clears its message,
  and screen readers read new messages out.
- **The message by "Post parcel" names the field** ("Check the weight."),
  instead of "Check the field marked in red". It appears only after pressing
  Post.
- **A progress bar for the AI check.** A thin bar fills over the check's
  8-second limit, read from the same `TIMEOUT_MS` the check uses (now
  exported from `aiCheck.js`). With reduced motion it is hidden, and the text
  says the same.
- **Required fields come first.** The optional "Describe your item" check now
  comes after From, To, Weight, Item type and Deadline. Its suggestion still
  shows under "Item type".
- **The price and checklist count use equal-width digits**, so they do not
  jiggle as they change.
- **Button presses take 100ms** (was 160ms), across the app.

**Type scale (all pages)**
- **Letter spacing and line height now go with each text size**, set once in
  `@theme`: 13px +0.01em; 30–36px -0.01em; 48px and up -0.02em. Line height
  goes from 1.2 (20px) down to 1.0 (48px and up).
- **Fixed a hidden override.** A general heading rule set every heading to line
  height 1.05, which silently overrode any line height written on a heading.
  It now sits in Tailwind's base layer, so the size scale and any
  per-heading setting apply. Two Home headings asked for 0.95 and the hero
  asked for 0.92; those never applied, and once they did, letters touched.
  They now use the scale (1.0).
- **Equal-width digits** for the prices, amounts, scores and Dashboard totals.

**Materials**
- **Phone tab bar:** the page fades into the paper over 16px just above it,
  instead of stopping at a hard line.
- **More contrast (a device setting):** lines use the darker text colour, and
  form fields get a full ink outline.
- **No frosted glass**, on purpose: the cargo-label look is flat print.

- **Not changed:** the validation rules and messages, logic, data, webhooks,
  the AI check and tests.
- **Checked:** all 12 tests pass, and axe is clean on all 8 pages in both
  themes. Before/after screenshots were taken of the Send page, Home and the
  Dashboard, and in more-contrast mode.

## Stage 44: animation audit, removals, choreography, booked tick, mobile

Done in order, using Emil Kowalski's animation skills and Apple's guidance.

1. **Audit (deep):** ten findings. Five became plans in `plans/` (001–004,
   with plan 003 covering two findings); their status is in
   `plans/README.md`.
2. **Removed:**
   - the page fade between in-app pages (the most frequent action, so any
     fade read as delay);
   - the scroll reveals on Home's "How it works" steps (they held the content
     back);
   - the Dashboard delivery cards' hover lift and shadow (now a border-colour
     change only).
   Shortened: the tracker road (450 → 350ms) and the Admin reorder
   (380 → 250ms; the page cannot be clicked while it runs).
3. **Animate only what is new:** Delivery step cards rise only when the step
   changes while the page is open, and an "Accepted" badge settles in only
   just after someone accepts. Opening or revisiting a page shows everything
   in place.
4. **Five small answers to an action:**
   - inline form errors drop 2px into place;
   - the "which item type?" question unfolds from where "Post parcel" was;
   - "Accepted" settles in from the Accept button's side;
   - "How the score is calculated" opens smoothly;
   - the checklist tick appears at 5 of 5.
   All 150–200ms on the ease-out curve.
5. **Matches results as one wave:** the best match leads (12px, 280ms),
   options 2 and 3 follow at 60 and 100ms with less travel, and options 4 and
   5 fade in with option 3. It is over in 300ms and plays only the first time
   a parcel's results appear in the tab. Cards revealed by "Show all" fade in
   together.
6. **Booked:** when both sides have accepted, the "Match confirmed" message
   carries the success tick:
   - the message appears in 150ms and the circle settles from 90%;
   - the check finishes about 0.6s after the press, and phones that can
     vibrate tap twice on that frame;
   - the pickup card and the tracker road move at the same moment.
   The tick now starts at 90% everywhere (it was 60%).
7. **Review fixes:** the question panel unfolds from its top edge, where the
   button was. Quick fades drop 2px instead of only fading. Card rises default
   to 280ms (was 360ms).
8. **Mobile:**
   - the phone status bar colour (`theme-color`) and the tab icon were still
     the old green; they now match the header in both themes;
   - the theme switch, the logo and "See details" get a pressed state;
   - the code box's return key says "Go";
   - long-pressing a checklist row no longer selects its text.

- **Checked:** all 12 tests pass, and axe is clean on all 8 pages in both
  themes. Playwright confirmed:
  - the Matches wave timings (0/60/100ms), with nothing animating on a
    revisit;
  - no page fade;
  - the booked haptic firing on the same millisecond the check completes.

## Stage 45: design rules written down (DESIGN.md, CLAUDE.md, a check)

The design corrections and choices from the last few days are now rules, so
future work follows them without being corrected again.

- **`DESIGN.md`:** 11 rules, each with its reason and the date and words it
  came from. They cover colour (60/30/10 with tokens), surfaces and layout
  (no gradients, glows or emoji icons; left-aligned), typography (IBM Plex;
  no small ALL CAPS), copy (no marketing phrases; "our estimate" on
  unmeasured figures; the About page matches what the code sends), motion (no
  page or scroll animations; only what changed; 300ms or less on the ease
  tokens) and interaction (phone first; separate sender and carrier pages).
- **`CLAUDE.md`:** read DESIGN.md before UI work, and show before/after
  screenshots before anything goes live.
- **`npm run check:design`** (`scripts/check-design.cjs`, plain Node, no new
  libraries) checks six of the rules. It finds 0 problems in today's code. A
  test file with one problem of each kind was flagged six times, and the
  check was then run clean again.

## Stage 46: the last two animation plans

- **Plan 003, step 1:** the message banner on the Delivery page (a wrong
  code, a confirmed pickup and so on) now fades in over 200ms on the ease-out
  curve. It was 300ms with plain `ease`.
- **Plan 004:** Home's price bars and its example code now play once per
  visit, like the intro. Coming back to Home shows the bars full and the code
  finished, using the same values as the reduced-motion version. The step
  scroll reveals this plan also covered were already deleted in Stage 44.
- **Checked:** all 12 tests pass, and `npm run check:design` finds no
  problems. In Playwright:
  - on the first visit the bars and code move;
  - on a return, nothing moves (bars full, code at its final digits);
  - the banner measured 200ms on `cubic-bezier(0.23, 1, 0.32, 1)`.
  (The first Playwright run wrongly showed movement on the return. The test
  had cleared storage while Home was already open; re-run from a fresh load,
  it was correct.)
- All four plans in `plans/` are now done.

## Stage 47: home page restructure (branch ccr-7df6bb23-nw9pnq)

Done on branch `ccr-7df6bb23-nw9pnq`, after merging `main` (#40–#45) into it
so the work builds on the latest app. Not merged to `main`.

- **Hero:** the two choices are now a side-by-side split, "Sender" and
  "Traveller", with thin rules and no boxes. Links, `data-testid`s and the
  profile switch are unchanged. The arrow's hover nudge was removed (no
  hover-only motion); pressing a half darkens it (colour, 100ms).
- **Trust strip** (new, under the hero): three facts, each checked in the code:
  - four checks on every traveller (`matching.js`);
  - a pickup code and a delivery code (`Delivery.jsx`);
  - money held until the delivery code is entered (`Delivery.jsx`).
  It fades in as the intro's last beat (200ms, a transition from
  `@starting-style`), once per visit.
- **Routes we cover** (new, one list): Islamabad to each of the other seven
  cities, from `CITIES`, `CITY_CODES` and `tripHours` in `constants.js`, with
  the road time. Each row opens the Send page as a sender. The team chose the
  heading over "Live routes", because the list is fixed, not live.
- **Already on the road:** text cut to one sentence; moved below the routes;
  hidden on phones (below `sm`). The photo and its credit are kept.
- **Closing:** a two-colour split (label black for senders, kraft for
  travellers), each half with one line and one button. The motorway photo
  is gone, so its credit was removed from the page, the About page and the
  README's photo credits. The file stays in the repository, unused.
- **Footer:** "Check customs rules before you send anything." is always
  visible. There is no terms page, so there is no link.
- **break-ui:**
  - a dev-only Demo / Worst case / Empty / One route toggle
    (`src/dev/`, `?data=…`), not in the production build;
  - findings reported and waiting for the team's decision.
- **Design check:** `npm run check:design` now skips `src/dev/`. The toggle
  is plain grey browser chrome on purpose, and it never ships.
- **Checked:**
  - build;
  - all 12 tests;
  - the design check;
  - axe on all 8 pages in both themes;
  - no sideways scrolling at 390px and 1440px;
  - full-page screenshots at both widths.

## Stage 48: break-ui fixes on the new home sections (branch ccr-7df6bb23-nw9pnq)

The six problems the worst-case data found, all fixed, with the team's
choices (stack the hero halves; hide an empty routes list):

1. **A city without a code** shows its name ("ISB → Mandi Bahauddin"), not "ISB →".
2. **An unknown road time** (a pair missing from the trip-time table gives
   0) is left out, instead of "about undefined hours" or "about 0 minutes".
3. **The hero split** puts the halves side by side while each has at least
   10rem, and stacks them when there is not room (for example at 200% text
   size, where "Traveller" was cut off). The rule between them is a 1px gap,
   so it works across or down.
4. **No routes:** the "Routes we cover" section is left out.
5. **Counts from the data:** the line under the heading counts the routes
   and cities ("the seven other cities", "one other city") instead of
   having them typed in.
6. **A trust fact with no detail** has no empty line under it.

- **Still open, not part of this work:** at 200% text size the page scrolls
  sideways because of older parts of the page: the profile picker, the hero
  headline (the long word "someone") and the example parcel pass. With the
  headline allowed to wrap, every new section fits.
- **Checked:**
  - build, all 12 tests, the design check, and axe on all pages in both themes;
  - all four toggle states at 320px, 390px and 1440px, at 200% text size and
    in dark mode;
  - the demo data looks as before, apart from "Sender" now being indented to
    match "Traveller".

## Stage 49: routes open with that route chosen (branch ccr-7df6bb23-nw9pnq)

- **Home:** each row in "Routes we cover" links to `#/sender/<from code>-<to
  code>` (for example `#/sender/ISB-KHI`). A route missing a code links to
  plain `#/sender`.
- **Send page:** reads those codes from the page id the router already passes
  (the Matches page uses the same id) and starts the form on that route. It
  ignores unknown codes, the same city twice or a missing part, and then
  starts on the usual Islamabad to Lahore. `navigation.js`, `App.jsx` and the
  profile logic are unchanged.
- **Checked:**
  - all seven routes open with the right cities;
  - `#/sender`, `#/sender/XXX-LHE`, `#/sender/LHE-LHE` and `#/sender/LHE` fall
    back to Islamabad to Lahore, and lowercase `isb-khi` works;
  - posting from ISB → KHI lands on Matches for Karachi;
  - all 12 tests pass, with no console errors;
  - the private preview was rebuilt and republished.

## Stage 50: footer note wording (branch ccr-7df6bb23-nw9pnq)

- **Footer note:** now "Check what you're allowed to send." (it was "Check
  customs rules before you send anything."). Every route is within Pakistan,
  where customs rarely applies. There is still no terms page, so there is no
  link. The `data-testid="customs-note"` is unchanged.
- **Checked:** build, all 12 tests and the design check. The private preview
  was rebuilt and republished.

## Stage 51: very large text (200%) on Home, the profile picker and the parcel pass

At 390px with text at 200%, every page scrolled sideways by 129px. Three
parts of the page caused it; all three are fixed. At normal text sizes
nothing changes: the same font sizes and heights, and pixel-identical page
tops at 390px and 1440px.

1. **Profile picker** (`Layout.jsx`): `min-w-0 max-w-full`, so the longest
   name can no longer make it wider than the screen (it reached 519px; now
   358px).
2. **Hero headline** (`Home.jsx`): each size is also capped by the screen
   width (`min(3.4rem, 15vw)`, `min(4.5rem, 11.5vw)` from `sm`,
   `min(5.6rem, 9vw)` from `lg`), plus `overflow-wrap: break-word` as a last
   resort. At normal text sizes the caps are above the sizes used. At 200%
   it is 58.5px (was 108.8px), so "someone" fits. The wording is unchanged.
3. **Parcel pass** (`ParcelPass.jsx`, `RouteCodes.jsx`, `index.css`):
   - the pass is a size container, so its big type is capped by its own
     width in `cqi` units: the route codes at `min(2.25rem, 17cqi)`, the arrow
     at `min(1.5rem, 11cqi)`, the code at `min(3rem, 22cqi)`;
   - the route wraps onto two lines if the cities cannot sit side by side;
   - the details use two columns while each has at least 5rem, otherwise
     one;
   - names and labels wrap instead of being cut short with "…";
   - the note moves under the code only when the code fills the row.
   At 200% nothing spills out (it was 156px).

- **After:** at 200%, Home, Carrier, Delivery and About no longer scroll
  sideways. Send (219px), Dashboard (100px), Admin (56px) and Matches (22px)
  still do because of their own content, which was not part of this fix.
- **Checked:** all 12 tests pass; the design check and axe on all pages in
  both themes are clean.

## Stage 52: very large text (200%) on Send, Matches, Admin and Dashboard

The last four pages that scrolled sideways at 390px with text at 200% (Send
219px, Dashboard 100px, Admin 56px, Matches 22px) now fit. All eight pages
are at 0. At normal text sizes the four pages keep the same heights and are
pixel-identical at 390px and 1440px (the only differences are sample-data
timestamps a minute apart).

- **Send** (`Sender.jsx`): the form's grids use `minmax(0, 1fr)` columns, so
  a city list or the map can no longer make a column wider than the screen.
  The route map is drawn to a fixed scale, so its labels do not grow with
  large text; the route is also written out in text under it.
- **Matches** (`RuleCheck.jsx`): a rule's text sits beside its icon while
  there is at least 12rem for it; with very large text it moves under the
  icon and uses the full row, so words do not break mid-way.
- **Status badges** (`StatusBadge.jsx`): `shrink-0 max-w-full` replaces
  `whitespace-nowrap`. A badge stays on one line when it fits, and wraps only
  when it is wider than all the space it has.
- **Dashboard** (`Dashboard.jsx`):
  - its two content columns use `minmax(0, 1fr)`;
  - a status row's count drops under its badge only when they cannot fit
    side by side;
  - the "0% / Target / 100%" scale labels keep a minimum gap so they cannot
    run into each other.
- **Checked:**
  - all 12 tests pass, and the design check and axe on all pages in both
    themes are clean;
  - all 8 pages: 0px sideways at 200%.

## Stage 53: very large text on tablets (the header)

From 768px (where the full menu bar replaces the phone tab bar) up to about
1180px, doubled text made the header too wide: 338px sideways at 768px,
206px at 900px and 82px at 1024px, on every page. At 768px the menu was also
drawn over the logo.

- **Header** (`Layout.jsx`): the header row and the menu may wrap. When the
  menu does not fit beside the logo it moves onto its own line, and its links
  wrap if needed. At normal text sizes everything fits on one line as before
  (the header is pixel-identical at 390px, 768px, 1024px and 1440px).
- **Known compromise:** at tablet width with doubled text, the light/dark
  switch ends up alone on the header's last line. Moving it up would mean
  rearranging the header, with a risk to how it looks at normal sizes.
- **Checked:**
  - all 8 pages at 390, 640, 768, 900, 1024, 1180 and 1440px with text at
    200%: 0px sideways everywhere;
  - all 12 tests pass, and the design check and axe in both themes are clean.

## Stage 54: animation review against the standards file

A full `review-animations` pass, this time checked against
`.claude/skills/review-animations/STANDARDS.md`. Verdict: Approve (nothing
blocking). Eight fixes:

1. **Trust strip:** fades in and rises 6px (it only faded before; a plain fade
   with no movement is flagged by the standards).
2. **Delivery message banner:** a 150ms fade with a 2px drop (`fade-in-quick`,
   as the booked message already used), instead of a plain 200ms fade.
3. **Hover colours:** Tailwind's `hover:` now needs `(hover: hover) and
   (pointer: fine)`, through `@custom-variant hover` in `index.css`, so a
   hover colour cannot stick after a tap on phones that say they can hover.
   The first version of this line used a syntax Tailwind ignored and silently
   dropped every `hover:` class; the built CSS was checked, and the block
   form fixed it.
4. **Reduced motion keeps colour:** buttons, card borders and the checklist
   count still fade their colour; only the press-shrink is turned off.
5. **AI suggestion card:** 250ms (was 300ms).
6. **Code roll:** uses the shared `--ease-out` curve instead of a hand-typed one.
7. **Phone header:** hides in 200ms and comes back in 250ms (was 250ms both
   ways).
8. **Colour changes use `ease`:** the card border and the tracker's stop
   colours.

Kept on purpose:
- the delivery road (350ms, explains progress);
- the wrong-code shake (rare error feedback, even though Enter can trigger it);
- the success tick (a celebration);
- the Home marketing motion (once per visit);
- colour press feedback on full-width rows instead of shrinking them.

- **Checked:**
  - measured in the old and new builds: transition properties, durations,
    curves, and the banner's keyframes;
  - all 12 tests pass, and the design check and axe are clean;
  - needs a real phone: whether hover colours still stick on Android, and how
    the new rise and drop feel.

## Stage 55: status notes on the Home map

- **What:** three small notes on the Home hero map follow the demo trip from
  Islamabad to Lahore: "Carrier matched" (Bilal Ahmed, best of 3), "Picked up"
  (code checked) and "Delivered in Lahore" (PKR 500 paid to carrier).
- **Why:** the map showed a parcel moving but not what was happening to it.
  The idea came from flight-tracking apps, which pin short status notes to
  the map.
- **Motion:** each note joins the existing once-per-visit map intro, in step
  with the parcel: matched as the route draws, picked up as it sets off,
  delivered as it reaches Lahore. On a return visit or with reduced motion,
  they are simply there.
- **Fit:** the first wording ran out of the boxes, so it was shortened. Text
  widths were measured in the browser. No note covers a city, a route or the
  fare tag at 390px or 1440px, in light or dark mode.
- **Checked:** all 12 tests pass, and axe and the design check are clean.

## Stage 56: delivery road back within the 300ms rule

- **What:** the Delivery tracker's road now grows in 250ms (was 350ms), and
  the last stop's settle starts at 200ms (was 300ms), so it still lands as
  the road arrives.
- **Where it came from:** two commits from 24 November on the
  `ccr-7df6bb23-nw9pnq` branch that never reached `main`. They were found
  while checking that branch before deleting it.
- **Why:** DESIGN.md says UI motion lasts 300ms or less, with the success
  tick as the only exception. The 350ms road (kept in Stage 54 because it
  shows progress) broke that rule. At 250ms the road still visibly travels,
  so it still shows progress.
- **Checked:**
  - side-by-side recordings at real and quarter speed (390px): the two look
    almost the same at real speed, and the road finishes about 100ms sooner;
  - all 12 tests pass; the design check and axe are clean.

## Stage 57: paper grain and a halftone photo

- **Idea:** a video of "22 backgrounds to make designs less flat". Two of
  them suit the cargo-label look: paper texture and halftone. The rest
  (glass, gradients, iridescent shapes, blurred photos) are banned by
  DESIGN.md or don't connect to parcels and roads.
- **Paper grain:** a faint speckle over the kraft page colour (`--paper-grain`
  in `src/index.css`). It's a 240px SVG noise tile drawn by the browser, with
  no image file and no library. Brown specks in light mode, quieter pale ones
  in dark mode, and none with "increase contrast". It covers the page only;
  cards and forms stay plain. It shifts the paper's average colour by about
  4/255, so text contrast barely changes.
- **Halftone photo:** the Daewoo terminal photo on Home is printed as dots in
  two colours: label black on kraft (light) and kraft dots on black (dark).
  The prints were made once with a small Python (Pillow) script, saved as
  4-colour PNGs of about 140 KB each, and only the one for the current theme
  loads. The photo credit now says "(cropped, printed as a halftone)", as the
  CC BY-SA licence asks for changes to be noted; the README says the same.
- **Fixed along the way:**
  - the first print lost detail, so the dots were made finer;
  - the first dark print read as a negative, so the dark version puts dots
    on the light parts of the photo;
  - the screenshot script never applied dark mode (a hash change doesn't
    reload the page). It now reloads, and the map notes were rechecked in
    real dark mode.
- **Checked:** before and after at 1440px and 390px in both themes; all 12
  tests pass; the design check is clean; axe is clean on 8 pages in both
  themes.

## Stage 58: grain under the tab bar, a duration check, the halftone script

- **Grain above the phone tab bar:** the 16px strip where the page fades
  into the tab bar was flat paper colour, so it showed as a smooth band
  against the grain. It now uses the grainy paper, faded out with a mask.
- **Motion durations are now checked (C5 in `npm run check:design`):**
  - it reads every animation and transition in `src/index.css` and fails on
    any lasting over 300ms;
  - the motions allowed to run longer are now named in DESIGN.md and in
    `LONG_MOTION_ALLOWED`: the success tick and the "Paid" stop; the Home
    intro, price bars, code and photo fade (once per visit); and the AI
    check's 8-second wait bar;
  - tested by putting the old 350ms delivery road back: the check caught it
    with the right line number.
- **`scripts/halftone.py`:** the Pillow script that prints the terminal photo
  as a halftone (`light` or `dark`). The two prints were regenerated with it
  so the files match the script; they differ from the approved ones by about
  2/255 on average, which doesn't show.
- **Checked:** all 12 tests pass, the design check (with C5) is clean, and
  axe is clean on 8 pages in both themes.

## Stage 60: shared backend, part 1 (accounts and shared data)

- **What:** with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set,
  the app uses Supabase: email-and-password accounts (sender or carrier, one
  admin) and one shared database for trips, parcels, deliveries and codes.
  Without them nothing changes: localStorage and demo profiles.
- **How:** `src/lib/server.js` (sign-in, load, save) and
  `src/lib/serverRows.js` (records to rows and back, only changed rows are
  sent). Pages keep calling `save()`. A new `SignIn` page appears for every
  page except Home and About when signed out. "Switch to …" buttons, the demo
  picker and "Reset demo data" are hidden with real accounts. The Admin page
  is for the admin only.
- **Rules:** `database/02-sign-in-and-rules.sql`. Signed-in people see trips,
  parcels and deliveries; they add only their own; they change only what they
  take part in (any carrier may mark a waiting parcel "Carriers found"); the
  admin can change anything; codes are visible to the two people on the
  delivery; signed-out visitors see nothing.
- **Left for part 2:** checking codes on the server (so the carrier no longer
  needs to read them), the timed rules, the Make.com calls, and stricter
  checks on which fields each person may change.
- **Checked:** against a local copy of Supabase, two real accounts did the
  whole flow (post, match, accept, pickup code, delivery code, payment
  released); a third account could not read the codes or change the parcel
  through the API; signed-out requests were refused. Unit tests (with new row
  tests) and all 16 browser tests pass without the backend.

## Stage 61: shared backend, part 2 (codes and timers on the server)

- **Codes:** when both people accept, the server makes the two codes
  (`database/03-codes-and-timers.sql`). Only the sender and the admin can
  read them; the carrier's phone never receives them. The carrier types a
  code and the server checks it (`enter_code`), keeping the wrong-code count
  and freezing the payment after 3 wrong codes, as before.
- **Guard:** only the server or the admin can mark a delivery picked up or
  delivered, move the money, change the wrong-code counts, or accept for
  the other person. Tried from the carrier's account: refused.
- **Timers:** every 5 minutes (pg_cron) the server ends requests whose
  carrier left before both accepted, sends their parcel back to matching, and
  flags parcels unmatched for 2 hours. The "another carrier fits" check on the
  server looks at route, time and space, not the vehicle type.
- **App:** with the backend, the Delivery page asks the server to check a
  code and then reloads; a save is followed by a reload so new codes appear.
  Without the backend nothing changes.
- **Checked:** against a local copy of Supabase: the full flow with a wrong
  code first ("2 tries left"); the carrier read 0 codes and could not mark the
  delivery delivered; 3 wrong codes froze the payment; the tidy-up declined
  an expired request and flagged a 3-hour-old parcel. Unit tests and all 16
  browser tests pass without the backend.

## Stage 62: fixes from the UX review (27 Nov 2026)

The eight fixes from the UX and accessibility review, one change each:

1. **Focus never hides behind the phone bars:** `scroll-padding` on phones
   keeps a field or button reached with Tab (or the keyboard's "Next") clear
   of the tab bar and the header. Before, the Send deadline and a Matches
   "Request" button ended up fully hidden (WCAG 2.4.11).
2. **"Waiting" looks different from "problem":** waiting badges (and the
   "0 of 5 checks ticked" counter) are plain paper with a dashed outline.
   Pink stays for problems; the accent red stays for money held and admin
   to-dos. Dashboard bars for waiting statuses are brown, not red.
3. **Carry form errors sit under their field**, marked with `aria-invalid`
   and `aria-describedby` and focused, as on Send; the box by the button
   names the field.
4. **Matches, "not available":** each carrier shows only the rule that
   failed; the checks it passed open on request. On a phone that list is
   about a third shorter (the whole page 13%).
5. **Admin disputes:** "Release to carrier" and "Refund sender" are both
   outline buttons, so neither looks like the expected answer. The "Yes"
   in the confirm step is solid.
6. **Carry page:** a carrier with a journey sees "Your Islamabad to Lahore
   trip: 1 parcel fits" with a "See parcels" button above the form.
7. **Shorter pickers:** Matches, Delivery and Carry pickers read
   "Islamabad to Lahore, 5 kg, 27 Nov" (time added only when two match);
   the rest is in a line under the picker.
8. **Rough edges from 26 Nov:** the phone header no longer slides in after
   a page change; under 360px the current-page pill is left out so the
   header stays on one row; tracker labels may wrap under 360px so they
   never touch; tab bar tabs are equal width and fit at 320px; the tracker
   uses the `--ease-out` token instead of plain `ease`.

- **Checked:** 16 of 16 browser tests and 12 unit tests pass; the design
  check is clean; a keyboard walk on Send, Matches, Admin and Carry at 390px
  finds no focused element under the tab bar (before: 14, 7, 6, 0).

## Stage 63: finishing the Home design pass

- **Prices on phones:** "PKR 1,000" and "PKR 500" in "What it costs" broke
  onto two lines at 390px. The cause was in `src/index.css`: the
  `text-wrap: pretty` (paragraphs) and `text-wrap: balance` (headings) rules
  sat outside a CSS layer, so they beat every Tailwind class and also switched
  wrapping back on, which cancelled `whitespace-nowrap`. Both rules now sit in
  the `base` layer, so a class on the element wins. "PKR 60" in the price note
  is also kept on one line with no-break spaces.
- **Motion tokens:** the Sender/Carrier choice and the route rows used plain
  `ease`; they now use `--ease-out`, as DESIGN.md asks.
- **Old comments:** "green band" and "amber bar" were left from the old green
  style; they now say label-black band and red bar.
- **New test 17:** the hero's "Where is it going?" picker (added in PR #65,
  never tested): the same city twice turns the button off; Lahore to
  Karachi opens the Send page on that route, and switches a carrier to a sender.
- **Checked:** 17 of 17 browser tests pass; unit tests and the design check
  are clean; Home at 1440px and 390px in both themes; every other page is
  pixel-identical before and after at 1440px and 390px.

## Stage 64: polish pass from the redesign brief (27 Nov 2026)

The team kept the "Cargo label" look and asked for a polish pass instead of a
new style.

- **Stress test (break-ui):** worst-case data (very long, very short and Urdu
  names, a 199.5 kg parcel, zero carriers, 120 extra deliveries) was loaded
  into the saved data and every page checked at 320, 390 and 1280px. Fixed:
  names over 20 characters no longer wrap the Request / Switch buttons
  ("Request this carrier"); pickers use city codes ("ISB to LHE, 5 kg,
  27 Nov") so they fit at 320px; "(Bus traveller (luggage))" now reads "by
  bus, as luggage"; "0 eligible carriers, ranked" is now "No carriers yet";
  the Dashboard target band is drawn on top of the bar, with its own wording
  over 100%; names are capped at 60 characters (sign-up form, and
  `database/04-name-limit.sql` on the server).
- **Colour tokens in three layers:** primitive (`--kraft-200`, `--tape-500`…),
  semantic (`--color-paper`…, the only layer dark mode changes) and component
  (`--btn-primary-bg`, `--card-border`…). Every page is pixel-identical in
  light and dark apart from the fixes. Button and card colour fades now use
  `--ease-out`.
- **Plain words:** "escrow" is no longer shown to users. The badge reads
  "Held safely by RaastaShare" (the stored value stays "Held in escrow", so
  the database and Sheet are unchanged) and the panel is titled "Payment".
  The zero-carrier box and the past-departure error say what happens next.
  The Make.com email text is unchanged.
- **Checked:** 17 of 17 browser tests and 17 unit tests pass, design check
  clean; axe-core 4.10 (WCAG 2.2 AA + best practice) finds 0 problems on 8
  pages at phone light, phone dark and desktop; the full journey (post, match,
  accept, both codes, payment released) passes at 1280px and 390px with all
  outside requests blocked.

## Stage 65: design pass with the design skills (27 Nov 2026)

A careful pass over the front end in the "Cargo label" style, run on the
team's own PC because the design skills live in `.claude/skills/`. Phase 1
reviewed every page at 390px and 1280px with twelve review skills and found
21 items. Ahmad approved 17; each batch was shown as before/after pictures and
kept only after his go-ahead.

- **Dark mode:** the main button is now light kraft with dark text (it was
  dark brown on a near-black card, about 1.4 to 1). Four pairs of
  near-identical colour tokens were merged; shadows and selected text use
  tokens instead of raw values.
- **Motion rules:** the wrong-code shake is 280ms on `--ease-out` (was 400ms,
  `linear`); the light/dark fade uses `--ease-in-out` (was plain `ease`). All
  motion lengths use five duration tokens (`--dur-press` 100ms to `--dur-long`
  300ms). The Matches wave plays only right after posting a parcel; opening
  Matches any other way shows the cards in place. `check:design` now reads the
  duration tokens and catches plain `ease`/`linear` and over-long motion in
  JavaScript (rules C3d and C3e).
- **Stamped labels:** almost everything was bold. Three versions were built
  behind a dev-only picker (quiet labels, stamped labels, bold for actions
  only); Ahmad picked stamped labels. Form labels, badges, rule chips, tab
  names and "Best match" use the condensed face at 600 (`stamp` utility). No
  new font. The picker was deleted afterwards.
- **Matches and Carry:** Carry shows the first reason a parcel does not fit
  and puts the rest behind "See N more reasons". Vehicle names read "a car",
  "as bus luggage", "Van or pickup" in sentences (stored values unchanged).
  The score lines up left on phones; "How the score is calculated" has an
  arrow; "Switch to a carrier" no longer wraps at 320px.
- **Dashboard and Admin:** counts have commas; Cost saved shows "—" and "No
  completed deliveries yet" when there are none; "Unmatched, retrying" in
  sentence case (stored value unchanged).
- **Home:** on desktop the headline sets in 3 lines (was 5) and the map's top
  lines up with it; after review the map was made larger (about 545px wide at
  1280px). On phones the map shows finished, since its intro ended below the
  first screen; the headline still rises in.
- **Phone tab bar:** labels stay 13px on small phones (were 11px under 360px).
- **Skipped:** a home-screen icon and a link-preview image (new files, not
  picked), smooth scrolling for "See parcels" (would break the 300ms rule),
  gestures (nothing on the site is naturally dragged or swiped), and
  animate-expo (for React Native apps; this is a web app).
- **Checked:** after every batch, `check:design`, 17 of 17 unit tests and 17
  of 17 browser tests pass (run on an offline build: no Make.com address, all
  outside requests blocked). Final phone pass: no sideways scrolling, small
  text, input zoom, unnamed controls or contrast failures on any page at
  390px or 320px, light or dark. The full journey (post, match, both accepts,
  a wrong code, both codes, payment released) was run at 390px with the
  motion recorded frame by frame, then Reset demo data was pressed.

## Stage 66: Home page rules and redesign (28 Nov 2026)

Ahmad asked for a "Home page" section in DESIGN.md, then for the Home page to
follow it, in one PR.

- **DESIGN.md:** new "Home page" section (hero, map, motion on Home,
  walkthrough, surfaces and copy). None of it is marked "(checked)": the
  design check does not test these rules.
- **Route finder:** visible From and To labels, on a flat surface instead of
  the grainy page. The button is "Find a carrier" and opens the Send page with
  the two cities chosen. The chosen cities live in Home, so the map, the fare
  and the link always show the same route. "Post a journey" is now a quiet
  link under the finder; the Sender/Carrier split in the hero is gone (the
  closing section still offers both).
- **Map:** any pair of the eight cities can be drawn. The road is the shortest
  way along the lines (`roadBetween` in `HeroMap.jsx`). The chosen road is
  heavy ink with its two end cities large; the other lines and names are thin
  and muted. The fare tag shows the route codes and the app's own price. The
  "Carrier matched / Picked up / Delivered" notes moved to the walkthrough.
- **Motion:** a route change redraws only the new road (`.route-change-line`,
  `--dur-long`, `--ease-in-out`); the fare and link change at once. Each road
  is a new element, so a quick second change replaces the first. A change
  during the intro ends the intro. Reduced motion: no redraw.
- **How it works:** one phone that keeps its size, three step buttons (a tab
  list: arrow keys, Home, End, Enter, Space). The screens are small live
  pieces of the app (parcel summary, the real ranked match, the pickup pass)
  instead of shrunk screenshots, which were deleted. Changing step fades the
  screen in (`.step-swap`, 200ms; none with reduced motion).
- **Copy:** shorter hero sentence; "Save 50%" now says "our estimate";
  "Payments are simulated in this student prototype" in the trust strip and
  the Accept step. The footer disclosure is unchanged.
- **Hero fit:** at 1365 × 688 the button's bottom is at 636px (was 693px, cut
  off), from a smaller desktop headline and the shorter sentence.
- **Checked:** `check:design` passes, 17 of 17 unit tests, 18 of 18 browser
  tests (new test 18: the map, fare and link follow the finder). Before and
  after screenshots in `/mnt/project-files/home-redesign/`.

## Stage 67: animations from the recorded websites (29 Nov 2026)

Ahmad asked which animations from his recorded example sites we could use,
"hypothetically ignoring the design rules", liked all 14 demos and asked for
them on Home. He then asked to drop the box-flap opening: "just let it fade
in". Each one is listed as a named exception in DESIGN.md ("Motion from the
recorded websites"), and all of them switch off with reduced motion.

- **New file:** `src/components/HomeMotion.jsx` holds the shared pieces
  (scroll road, code stickers, count-up, ink fill, torn cover, page fade,
  line-by-line headline, route ticker, parallax, cursor label).
- **Home:** first-visit fade-in (600ms), headline rises line by line, the map
  bus with a parcel on its roof, walkthrough autoplay with a progress line,
  a tap-to-explain dot on the pickup pass, code stickers and a scrolling road
  under "Routes we cover", a map preview that follows the hovered route
  (desktop), a cursor label on route rows, a route ticker, a parallax photo
  band, and a cost band that tears open, counts up and fills the price.
- **Design check:** the new long animations are allowed by name in
  `scripts/check-design.cjs`; the ticker is the second allowed linear easing.
- **Checked:** `check:design` passes, 25 of 25 browser tests. Videos in
  `/mnt/project-files/motion-build/`.

## Stage 68: poster-size Home headline (29 Nov 2026)

Ahmad asked for a bigger, bolder headline like the Tale of Two Tails site.
Two mockups were shown (keep the map, or remove it); he chose to keep the map.

- **Hero:** the headline now runs across the full width above the route finder
  and the map, at up to 6.6rem on desktop (two lines), tighter letter spacing.
  The finder and map stay side by side, the map still half the width.
- **DESIGN.md:** new Hero rule for the full-width, poster-size headline.
- **Checked:** `check:design` passes, 25 of 25 browser tests. At 1365 × 688
  the "Find a carrier" button's bottom is at 563px. Screenshots in
  `/mnt/project-files/hero-headline/`.

## Stage 69: ideas from the recorded websites (29 Nov 2026)

Ahmad picked ideas 6, 9, 12, 14, 15, 16, 18, 20, 21, 22 and 23 from the ideas
page made from his screen recordings. Each is listed in DESIGN.md ("Ideas from
the recorded websites").

- **Home:** "What can't go" section (14) and the FAQ in two columns with a
  "Check what you can send" button (12); count boxes beside "Routes we cover"
  and "FAQ's" (18); the courier estimate stays an outline while RaastaShare's
  price fills in (9); two tap-to-explain dots on the pickup pass (16); crop
  marks on the terminal photo (21); "Where your money goes" (23); a pinned
  "Find a carrier" bar on phones (6).
- **Every page:** a fuller footer with tiles and "Back to top" (15), the name
  in huge letters cut off at the bottom (20), and a red dot on the Delivery
  tab when a delivery is waiting on you (22, `waitingOnYou` in delivery.js,
  with unit tests).

## Stage 70: tap a city on the map, carrier faces (29 Nov 2026)

Ideas 26 and 27 from the Dialedweb recording (site 9), both approved by Ahmad.

- **Map (26):** tap any city on the Home map to make it the "To" city. The
  finder and the road on the map update together. With a mouse, pointing at
  a city first shows a small tag with its code, name and road time
  ("About 6.5 hours · tap to send here"). `roadTime` moved to format.js so the
  map and Home share it.
- **Carrier faces (27):** beside "Post a journey" at the bottom of Home, a row
  of overlapping initial circles for the carriers who have posted trips, with
  "+N" and "N carriers have posted trips". Hidden when there are none.
- **Checked:** `check:design` passes, 30 unit tests, 25 of 25 browser tests
  (test 18 now taps Karachi on the map). Screenshots in
  `/mnt/project-files/site-ideas-build/26-27/`.

## Stage 71: motion tips and a flip (30 Nov 2026)

Ideas 28 to 33 from two videos Ahmad sent (a "10 design tips" motion video,
Site 10, and a roundup of website effects, Site 11). All listed in DESIGN.md.

- **Map (28):** the bus rolls back a few units before it drives a new road
  (`windUp` in HeroMap.jsx gives the direction).
- **Exits (29):** `useExit` in motion.js keeps a field error, the AI card or
  the Delivery message on screen for 150ms more so it fades out.
- **Delivery (30):** a new step card's lines settle 40ms apart after it.
- **History (31):** rows cascade in 50ms apart.
- **Home photo (32):** opens from a strip as it scrolls into view. The band
  had to change from overflow-hidden to overflow-clip: a hidden one is its
  own scroll box, so the view timeline never moved.
- **Pass (33):** on Delivery the code stub starts as an ink cover and flips
  to the code when tapped. Tests still read the code (it is in the page,
  only face down).
- **Checked:** `check:design` passes, 30 unit tests, 25 of 25 browser tests.
  Clips (slowed to a third) and stills in
  `/mnt/project-files/site-ideas-build/28-33/`.

## Stage 72: lighter versions of the Site 11 effects (30 Nov 2026)

Ideas 34 to 37, asked for as "what more can we do" with the effects
roundup video. None needs a 3D library.

- **Home photo (34):** a lens shows the real photo through the halftone
  print (CSS mask at the pointer; new import of photo-daewoo-terminal.webp,
  which was in the assets but unused).
- **Routes heading (35):** the city tags are a new `Sticker` in
  HomeMotion.jsx with a small spring.
- **Delivery (36):** `ParcelPass` takes `torn`; Delivery keeps the used step
  on screen 900ms with `useExit` so the stub can fall.
- **Home map (37):** `HeroMap` takes `trips` (open journeys from
  `isAvailable`), one looping bus each.
- **Checked:** `check:design` passes, 30 unit tests, 25 of 25 browser tests.
  Stills and clips in `/mnt/project-files/site-ideas-build/34-37/`.

## Stage 73: the headline's city and "Leaving from" (30 Nov 2026)

Ideas 38 and 40, from the Dribbble recording. Idea 39 ("Trips posted now")
was left out.

- **Home hero (38):** `LineByLine` takes a `tail` word, drawn on a black
  label (`.lbl-city`); a new word slides up (`.lbl-swap`, 300ms).
  `useRotatingRoute` in Home.jsx moves the route on every 4 seconds until a
  `pointerdown` or `focusin` inside the hero, and waits while the hero is off
  screen or the tab is hidden. The route now has a `picked` flag; choosing in
  the finder or on the map sets it. The desktop headline went from 6.6rem to
  5.2rem: at 6.6rem it made three lines and pushed "Find a carrier" below the
  first screen at 1365 × 688 (button bottom 734px, now 593px).
- **Routes we cover (40):** `routesFrom(city)` builds the list; a new
  `LeavingFrom` row of eight code buttons (`aria-pressed`) sets it. Hidden
  with the dev worst-case data, which keeps its own list.
- **Tests:** new browser test 26 waits for the city to move, checks the map
  follows, checks it stops after the finder is focused, and picks Lahore.
- **Checked:** `check:design` passes, 30 unit tests, 26 of 26 browser tests.
  Stills and clips in `/mnt/project-files/site-ideas-build/38-40/`.

## Stage 74: "next trip" chips on the Home map (2 Dec 2026)

Idea 45, from the EventBeds recording (ideas 46-48 were left out).

- **Home map (45):** `HeroMap` works out the earliest open trip from each
  city (`nextTrips` in `src/lib/format.js`) and draws a small ink chip with
  `nextTripLabel` ("Today 9 PM", "Tomorrow 7 AM", "Fri 7 AM", Pakistan
  time) at a fixed spot per city (`chip` in `CITIES`). Peshawar has a second
  spot for when it is a chosen end, with tomorrow named by its weekday so it
  fits. No open trip, no chip. The map's `aria-label` reads the times out.
- **Tests:** new unit file `tests/unit/next-trip.test.js`; new browser test
  27 checks the Islamabad chip and that Karachi and Quetta have none.
- **Checked:** `check:design` passes, 34 unit tests, 27 of 27 browser tests.
  Stills in `/mnt/project-files/next-trip-chips/`.
