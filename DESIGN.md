# RaastaShare design rules

Rules the team has set or confirmed for how RaastaShare looks, reads and
moves. Each has its reason, and a comment with the date and what was said.
Read this before building or changing any UI. `npm run check:design` enforces
the rules marked **(checked)**.

The current look is **"Cargo label"**: kraft paper, label-black print and one
fragile-tape red, with plain industrial type. It replaced the earlier green
style and the old instruction not to change the design style.
<!-- 2026-11-23: redesign brief; team picked option B, "Cargo label" -->

## Color

- **Colour is split 60 / 30 / 10, always with the tokens in `src/index.css`:**
  - 60%: `--color-paper` for the page;
  - 30%: `--color-brand` for the header, buttons and bands;
  - 10%: `--color-hold` red, only for the few things that need attention:
    savings, money held, the current page and focus rings.
  Errors and disputes use `--color-fail` (oxblood), never the accent red.
  Something that is only waiting (not done yet, nothing wrong) uses plain
  paper with a dashed outline, like a button that is not ready, never pink.
  <!-- 2026-11-27: "Run all the fixes" (UX review fix 2) -->
  Never write a raw hex colour in a component; use a token class or
  `var(--color-…)`. **(checked)**
- **Colour tokens come in three layers** in `src/index.css`: primitive (the
  raw colours, e.g. `--kraft-200`, `--tape-500`), semantic (`--color-paper`,
  `--color-hold`…, the only layer dark mode changes) and component
  (`--btn-primary-bg`, `--card-border`…). Pages use the semantic layer;
  `.btn`, `.card`, `.field` and the focus ring use the component layer.
  Why: one place to change a colour, and dark mode stays one short list.
  <!-- 2026-11-27: redesign brief, phase 2 ("run all the fixes") -->
- **A button never wraps a long person's name.** Names over 20 characters
  become the role on the button ("Request this carrier", "Switch to the
  sender"); the full name is always shown beside it. Names are at most 60
  characters (sign-up form and `database/04-name-limit.sql`).
  Why: the stress test showed 3-line buttons on phones.
  <!-- 2026-11-27: redesign brief, phase 2 ("run all the fixes") -->
  Why: the brief asks for "60% main colour, 30% secondary and 10% a colour that
  completely contrasts". The accent only works if it stays rare.
  <!-- 2026-11-23: "For coloring, use a 60-30-10 scheme…" -->

## Surfaces and layout

- **No decorative gradients, no glow shadows, no emoji as icons.** Icons come
  from `src/components/Icons.jsx`. **(checked)**
  Why: these are the clearest signs of an AI-made site.
  <!-- 2026-11-23: "Avoid: purple/blue gradients, glowing cards, emoji icons" -->
- **Two corner sizes, both nearly square:** `rounded-control` (3px) for
  buttons, fields, chips and badges, and `rounded-surface` (4px) for cards,
  bands and the parcel pass. Badges are square stamps, not round pills.
  `rounded-full` is only for things that really are round: dots, ticks and
  bars. Tailwind's own sizes (`rounded-lg`, `rounded-2xl`…) are switched off.
  **(checked)**
  Why: four names for two sizes, plus pill badges and a 44px phone frame,
  made the corners look random and templated.
  <!-- 2026-11-28: AI-slop audit, "Go ahead with all" -->
- **The phone outline on Home keeps its round corners and shadow**
  (`rounded-phone`, `--shadow-lift`). It is the one exception to the corner
  rule above.
  Why: it reads as a phone; the flat version was tried and turned down.
  <!-- 2026-11-28: "keep the home screen as the phone" -->
- **On desktop (1024px and up) the Home map takes at least half the hero
  width.** If the headline needs room, make the headline smaller; never shrink
  the map to fit the text.
  Why: the map is the page's main picture.
  <!-- 2026-11-27: "Could you increase the size of the map a little bit?", then confirmed the rule and reason -->
- **Layouts are left-aligned.** Do not centre whole sections or pages of text.
  Why: the brief named "everything centred" as an AI tell, and labels and
  signs are read from the left.
  <!-- 2026-11-23: "left-aligned layouts" -->

## Typography

- **Headings use IBM Plex Sans Condensed (`font-display`); everything else uses
  IBM Plex Sans.** Never Inter or a generic system font.
  `font-sans` is mapped to IBM Plex Sans, so it can never bring back the
  system font.
  Why: strong, plain, industrial type, like printing on a shipping label.
  <!-- 2026-11-23: "avoid generic fonts like Inter… strong, plain typography" -->
- **Pickup and delivery codes use IBM Plex Mono (`font-mono`), and so do
  the city code tags on Home (on the map, beside "Routes we cover", under
  its scrolling road and in the departure-board ticker); nothing else does.** It is the typewriter cut of the same family: every digit is
  the same width, so a code is easy to read out one by one.
  Why: borrowed from IBM's Carbon system, which uses Plex the way we do.
  <!-- 2026-11-29: awesome-design ideas, "Do them" (A1) -->
- **Small labels are "stamped": the condensed face at 600 (`stamp` in
  `src/index.css`).** Form labels, status badges, rule chips, tab names and
  "Best match" use it. Body text stays in the plain face, and bold is kept for
  names, money and buttons.
  Why: almost everything was bold, so nothing stood out. Of three versions
  (quiet labels, stamped labels, bold for actions only), stamped kept the
  labels strong and reads most like a shipping label, with no new font.
  <!-- 2026-11-27: design pass, finding 2, "do stamped labels" -->
- **No small ALL-CAPS labels.** Labels and eyebrows are in sentence case.
  **(checked)**
  Why: tiny tracked-out capitals are a well-known sign of an AI-made site.
  <!-- 2026-11-22: "fix A" (the reel's AI-slop list) -->

## Copy

- **No marketing phrases** such as "seamless", "revolutionize", "supercharge",
  "effortless" or "unlock". Say plainly what something does. **(checked)**
  Why: from the brief; marketing phrases make the site read as templated.
  <!-- 2026-11-23: "Avoid… marketing phrases like 'seamless' or 'revolutionize'" -->
- **Any figure we have not measured is labelled "our estimate"** wherever it
  appears: the PKR 1,000 courier price and the "about eight steps" with phone
  calls. This includes slides and the README.
  Why: the site is public, and an unmeasured number shown as a fact could
  mislead.
  <!-- 2026-11-22: "do A, B and C" (legal reel); 2026-11-24: keep "estimate" next to the pain line -->
- **The About page says exactly what the code sends elsewhere** (Make.com and
  the Google Sheet, Gemini, PostHog). A change that adds a tracker, cookie or
  endpoint updates the About page and the README in the same change.
  Why: a false privacy claim on a public site is a real problem, not a detail.
  <!-- 2026-11-24: kept PostHog, asked for the PR that made About accurate -->

## Motion

- **No animation when changing pages, and no scroll-reveal entrances.** Animate
  only what changed while the page is open: a step card when the step changes,
  a badge just after an action. Opening or revisiting a page shows its
  finished state.
  Why: people change pages all the time, so any animation there reads as delay,
  and scroll reveals hold content back.
  <!-- 2026-11-24: "do all removals" (removed the page fade and Home scroll reveals, both added earlier on request) -->
- **UI motion lasts 300ms or less and uses only the `--ease-out` and
  `--ease-in-out` tokens.** Never `ease-in` and never `transition: all`.
  **(checked)** The success tick (`SuccessTick`: journey posted, parcel booked,
  delivery paid) is the one celebration and may run to about 0.6s.
  Why: motion that is short and consistent makes the app feel fast; one
  celebration keeps it special.
  <!-- 2026-11-24: approved the timing findings from the animation audit -->
- **Motion lengths come from the duration tokens** in `src/index.css`
  (`--dur-press` 100ms, `--dur-quick` 150ms, `--dur-short` 200ms, `--dur-base`
  250ms, `--dur-long` 300ms), and motion played from JavaScript (the
  wrong-code shake) follows the same limits and curves. **(checked)**
  Why: lengths typed by hand had drifted to seven different values, and the
  shake (400ms, `linear`) and the theme fade (plain `ease`) broke the rules
  without the check noticing.
  <!-- 2026-11-27: design pass, "do all the fixes you mentioned" (findings 3, 4, 6) -->
- **The Matches wave plays only right after posting a parcel.** Opening
  Matches any other way shows the ranked carriers in place.
  Why: it played the first time any parcel was opened in a tab, which made it
  a page entrance.
  <!-- 2026-11-27: design pass, finding 13 -->
- **Named exceptions to the 300ms limit.** Only these may run longer. The
  check lists them in `LONG_MOTION_ALLOWED` (`scripts/check-design.cjs`), and
  a new one is added in both places, with its reason:
  - the success tick and the delivery tracker's "Paid" stop settling (the
    one celebration);
  - the Home intro, once per visit: the hero, the route drawing, the city
    stops and the parcel's ride. Below 1024px wide the map sits under the
    first screen, so its parts (route, stops, ride) show finished and only the
    hero rises in;
    <!-- 2026-11-27: design pass, finding 12 (the map intro ended before anyone scrolled to it) -->
  - Home's price bars and departure-board code, once per visit;
  - Home photos fading in once they have loaded;
  - the bar that shows the AI check's 8-second wait (a timer, not an effect).
  Why: the 300ms rule was written without them, so the check could not
  enforce it, and a 350ms delivery road went unnoticed until 25 November.
  <!-- 2026-11-25: "do 1, 2 and 3" (name the exceptions, check durations) -->

### Motion from the recorded websites

- **These Home animations are allowed even where the rules above say no**
  (scroll effects, longer than 300ms, an animation when Home opens). They
  came from websites Ahmad recorded, were shown to him as live demos, and he
  asked for all of them. Each is named in `LONG_MOTION_ALLOWED` where it
  runs longer than 300ms, and every one is off with reduced motion (it
  shows its finished state). The numbers match the demo page.
  1. A road under "Routes we cover" draws itself as you scroll, and undraws
     if you scroll back.
  2. City code tags drop and bounce beside the "Routes we cover" heading the
     first time it is on screen, one after another.
  3. The two prices in "What it costs" count up from 0 and their bars grow,
     once, right after the torn cover (7) has gone.
  4. "How it works" moves to the next step by itself every 5 seconds while
     it is on screen, with a red line filling under the chosen step. It
     waits while the pointer or focus is inside and stops for good once
     someone picks a step.
  5. RaastaShare's price starts as an outline and fills with ink as the cost
     band scrolls up the screen. (It was the courier price until idea 9 below
     made the courier estimate stay an outline.)
  6. On the "Verify" step, two dots beside the pickup pass pulse twice;
     tapping one opens a short note (who is carrying it, what the code is for).
  7. A torn sheet of kraft paper peels up off the cost band the first time
     it is on screen.
  8. On the first visit in a tab, Home fades in (600ms). The box flaps from
     the demo were dropped.
     <!-- 2026-11-29: "drop the book opening sequence in the beginning, just let it fade in" -->
  9. On the map, a small bus carrying the red parcel drives the chosen road
     in the intro, with dust behind it, and drives a new road (1.2s) when the
     route changes. The red is still only the parcel.
  10. The headline slides up line by line on the first visit, instead of
      rising as one block.
  11. (Removed: a small map beside "Routes we cover" repeated the map at the
      top of the page.)
      <!-- 2026-11-29: "If we already got a map at the bottom next to the routes, doesn't that defeat the purpose of the map on top?" -->
  12. A black departure-board ticker under the trust strip slides every
      route and its road time sideways, at an even speed (linear, like the
      AI-check bar), and stops under the pointer. It is a fourth black band;
      that is allowed for this strip only.
  13. The "Already on the road" photo moves a little slower than the page.
  14. On screens with a mouse, a "Find a carrier" label follows the pointer
      over the route list; the normal pointer stays.
  Why: Ahmad liked these from the recorded sites and asked to use all of
  them, knowing they break the rules above.
  <!-- 2026-11-29: "Show me what each would look like", then "All these are great, could you implement them?" -->

## Interaction

- **Design and check every change at phone width (390px) first.**
  Why: most users are on phones.
  <!-- 2026-11-24: "as most users are on mobiles" -->
- **Senders and carriers each see only their own pages.** A new page declares
  who it is for in `NAV_ITEMS` (`src/components/Layout.jsx`): `for: 'sender'`,
  `'carrier'`, `'both'` or `'team'`.
  Why: the two roles have different jobs, and mixing their pages confused both.
  <!-- 2026-11-22: "why not make it separate?" then "Let's go with your suggestion" -->

## Home page

These rules are for Home only. The Home rules above still apply: the map
takes at least half the hero from 1024px up, the phone outline keeps
`rounded-phone` and `--shadow-lift`, and the Home intro is a named motion
exception.
<!-- 2026-11-28: Home page standards brief, "edit DESIGN.md only"; then "move the three shipment milestones off the hero map and into the walkthrough" -->

### Hero

- **The hero's first job is finding a carrier.** In this order: a short
  headline, one sentence that explains the service, a route finder with
  visible "From" and "To" labels (no weight box and no fare: prices are
  in "What it costs" further down), and one primary button, "Find a carrier", which opens the Send page with those
  two cities chosen. Carriers get a secondary "Post a
  journey" link, never a second primary button.
  Why: most visitors arrive with a parcel; one clear action beats two equal
  choices.
  <!-- 2026-11-29: "Leave out the weight category entirely, even the statement", then "delete the ISB-LHE 5kg PKR 500 entirely" -->
- **At 1365 × 688 and default zoom, the whole "Find a carrier" button is on
  the first screen.** Make the headline or the sentence shorter before
  making the map smaller.
  Why: a common laptop size; a button cut off at the fold looks broken.
- **The headline is poster size and runs across the full width of the
  hero,** above the route finder and the map (which sit side by side from
  1024px up). It stays in IBM Plex Sans Condensed Bold, in sentence case.
  Why: a big, confident title like the Tale of Two Tails site, while the map
  keeps its half of the hero.
  <!-- 2026-11-29: "keep the map but do the second option" (mockup A: big headline across the top, map kept) -->
- **At 390px wide, the route finder and its button come before the map.**
  Why: on a phone the task comes first and the picture second.
- **With larger text (browser zoom or a bigger default font) the page simply
  scrolls.** Never fix the hero to the screen height or hide overflow to
  keep the button on screen.
  Why: people who enlarge text must be able to reach everything.

### Map

- **The map and the "Find a carrier" link always show the same two
  cities.** Changing From or To updates both.
  Why: a map showing one route next to a search for another is confusing.
- **The chosen route stands out through a heavier line, labelled end cities
  and stronger contrast, using the ink and paper tokens.** The rest of the
  network stays quiet: thinner, lighter lines (`--color-route-2`,
  `--color-route-3`) and smaller city names. No new colours; the red
  `--color-hold` stays for the parcel only.
  Why: the eye should find the chosen route first; the network is context.
- **The map is printed like a road atlas on a shipping label.** The network
  lines are small roads (a `--color-route-2` edge with a `--color-surface`
  middle) with signs for the main highways (M-1, M-2, N-5, M-4, N-25); a
  thin ink frame with corner marks goes round it, with a north arrow and
  "Diagram, not to scale"; and the two chosen cities get a black code tag
  in IBM Plex Mono. Everything stays inside the picture's edges, so nothing
  is cut off on a phone.
  Why: it reads as real roads people already travel, and the frame and tags
  match the parcel pass.
  <!-- 2026-11-29: map ideas M1, M2 and M3, "combine all three together" -->
- **The shipment's milestones (matched, picked up, delivered) are told in the
  walkthrough below, not as notes on the map.**
  Why: the map shows where; the walkthrough shows what happens.
- **Every price says where it comes from.** Prices the app calculates (base
  fee plus a fee per kg, `src/lib/pricing.js`) are shown as plain prices.
  The courier price, and any saving worked out from it, is labelled "our
  estimate" (see Copy above).
  Why: the app's own fee is exact; the comparison is not measured.

### Motion on Home

- **The intro and a route change are two different things.** The intro plays
  once per visit, as set out in the Motion exceptions above. A route change
  is ordinary UI motion: it lasts `--dur-long` (300ms) and uses
  `--ease-in-out` (something moving) or `--ease-out` (something appearing).
  Why: the intro is a one-time welcome; a route change answers the person
  and must feel instant.
- **On a route change, the selection and link update at once; only the
  drawing animates.** A new change stops any animation still running and
  starts from the current picture, so fast changes never queue up. A change
  made during the intro ends the intro and shows the new route.
  With reduced motion, the new route simply appears.
  Why: the data must never wait for an animation.
- **A route-change animation gets its own CSS class, not one that starts with
  a name in `LONG_MOTION_ALLOWED`** (such as `.route-draw`).
  Why: the duration check skips those names, so it would not catch a long
  route change.
- **The no-page-animation and no-scroll-reveal rules still apply on Home.**

### Walkthrough ("How it works")

- **On desktop, one phone with three step buttons.** The phone stays in place
  and keeps its size; choosing a step changes only what is on its screen.
  The step buttons work with Tab, Enter and Space and show which step is
  chosen.
  Why: one steady picture is easier to follow than three phones down the
  page.
- **Each screen shows the smallest readable piece of the real app that
  explains that step**: the parcel summary, the carrier match, the pickup
  pass. Not a whole page shrunk down. They are built from the app's own
  parts and tokens, so they follow light and dark mode.
  Why: a whole page at phone-frame size is too small to read.
- **Each milestone sits with the step it explains:** "Carrier matched" with
  Accept, "Picked up" and "Delivered" with Verify.
- **Changing step is a short transition** (`--dur-short`, `--ease-out`), and
  with reduced motion the new screen simply appears.
- **The pickup pass and its code stay large in the "Verify" step.**
  Why: the code is the idea that replaces phone calls.
- **On phones, the step buttons sit right next to the phone,** so the screen
  is in view when a step is chosen.
- **Any depth effect (a tilt or shadow shift) is small and optional.** The
  walkthrough reads the same without it, and with reduced motion it is off.

### Surfaces and copy on Home

- **Broad page areas show the kraft grain (`--paper-grain`); forms, dense text
  and the parcel pass sit on quiet, flat surfaces (`--color-surface`).**
  Why: texture gives the page its paper feel, but grain under small text and
  form fields makes them harder to read.
- **Home keeps the house style:** IBM Plex type, square controls
  (`rounded-control`), the colour meanings above and the three token layers
  with dark mode.
- **Where Home first explains how payment is protected, it also says that
  payments are simulated in this student prototype.**
  Why: the site is public, and no real money moves.

### Ideas from the recorded websites

These come from the ideas page made from Ahmad's screen recordings of other
sites. He picked them by number; the numbers match that page.
<!-- 2026-11-29: "do the ones you mentioned, namely 12, 14, 6 and 9, also do 15, 16, 18, 20, 21, 22 and 23" -->

- **6. On phones, a slim black bar with the chosen route (Plex Mono codes)
  and "Find a carrier" sits just above the tab bar** once the route finder has
  scrolled off, until the closing section comes on screen. It just appears,
  with no slide. Not shown from 768px up.
  Why: most visitors are on phones, and the main action was a long scroll away.
- **9. A price that is only our estimate is drawn as an outline; an exact
  price is solid.** It still says "our estimate" in words.
  Why: the look tells people which number is measured and which is a guess.
- **12. On desktop the FAQ heading and a "Check what you can send" button sit
  on the left, the questions on the right.** Phones keep one column.
- **14. "What can't go" is its own section on Home, above the FAQ:** the
  same list senders tick (`PROHIBITED` in constants.js), in two columns with
  thin lines. The footer keeps it too, for every other page.
  Why: people ask "can I send this?" before they trust a stranger.
- **15. The footer has the name, "Back to top", four tiles (What can't go,
  About this demo, Post a parcel, Post a journey) and the demo note.** Tiles
  are surface colour with a thin ink border and square corners.
- **16.** See Motion item 6: two dots beside the pickup pass.
- **18. A list heading can have a small square box with how many items the
  list has** ("Routes we cover", "FAQ's"). The number is always counted from
  the list, never typed.
- **20. "RaastaShare" in huge letters is cut off by the bottom of the footer**
  (on phones, by the top of the tab bar). It is a picture of the name, hidden
  from screen readers, in ink on kraft: not a black band.
- **21. Thin kraft crop marks sit inside the corners of the "Already on the
  road" photo,** like the frame round the Home map. They do not move.
- **22. A small red dot on the Delivery tab (phone tab bar and desktop menu)
  means one of your deliveries is waiting on you:** you still have to
  accept, or, as the carrier, type the pickup or delivery code
  (`waitingOnYou` in delivery.js). Screen readers hear "needs you".
  Why: red is the "needs attention" colour, and the dot saves opening Delivery
  to check.
- **23. "Where your money goes" shows the four steps in their real order**
  (money held, pickup code, delivery code, carrier paid) as ink line drawings
  joined by dashed arrows, with one red dot for the money held and a line
  underneath about both people rating the trip. It says payments are
  simulated.
- **26. Tapping or clicking a city on the Home map makes it the "To" city.**
  With a mouse, pointing at a city first shows a square tag with its code
  (Plex Mono), name and road time from the "From" city. The two end cities do
  nothing when tapped. The dropdowns stay the keyboard way to choose, and the
  map, the finder and the link still always show the same route.
  <!-- 2026-11-29: "26: This is good, let's do this" -->
- **27. Beside "Post a journey", round initials of the carriers who have
  posted trips, and a line counting them.** Counted from the journeys the
  app can see; nothing shows when there are none. Initials, never photos;
  six circles at most, then "+N".
  <!-- 2026-11-29: "27: This is also good" -->
- **28. The map bus winds up before it drives.** On a new route it rolls
  back 7 units against the road's first direction for 150ms, then drives
  (motion 9 now takes 1.35s in all). Off with reduced motion.
  <!-- 2026-11-30: "do all the ones you mentioned" (ideas 28-33) -->
- **29. Exits are shorter than entrances.** A field error, the AI
  suggestion card or the Delivery message that goes away fades out in
  150ms (`useExit` in src/lib/motion.js, `.leave-fade`). While it leaves it
  is hidden from screen readers and cannot be clicked.
- **30. Follow-through on a new delivery step.** The step card rises in, and
  its lines arrive just after it, 40ms apart (`.follow-through`).
- **31. History rows cascade in** 50ms apart like the Matches wave, only for
  the first 8 rows.
- **32. The "Already on the road" photo opens from a strip** down the middle
  to full width as it scrolls into view (scroll-driven, `.photo-open`), so
  the crop marks land last. Browsers without scroll-driven animations, and
  reduced motion, show the whole photo. The band uses overflow-clip, not
  -hidden, or the reveal never runs.
- **33. The code stub of the pickup and delivery pass starts face down.** An
  ink cover says "Tap to show the pickup code"; tapping flips the stub over
  (300ms) to the code and moves focus to it. Only the stub turns, the
  ticket and its notches stay. The example pass on Home still shows its code.
- **34. A lens over the terminal photo.** With a mouse, a 160px ring follows
  the pointer over "Already on the road" and shows the real colour photo
  through the halftone print. Touch, keyboard and reduced motion keep the
  plain print; the colour photo stays hidden until the lens is used.
  <!-- 2026-11-30: "these are good, implement the rest and open a PR" (ideas 34-37) -->
- **35. The city tags beside "Routes we cover" can be flicked.** They follow
  the pointer, lean with the throw and spring back to their place. Reduced
  motion: they stay put.
- **36. A used pass tears off.** When the carrier confirms the pickup or
  delivery code while the sender's page is open, the sender's code stub
  tears off at the dashed line (500ms, named in `LONG_MOTION_ALLOWED`),
  "Stub used" appears, and the next step follows 900ms later. Reduced motion
  goes straight to the next step.
- **37. Posted trips drive the Home map.** One small, quiet bus per open
  journey (at most 8) drives its road on a 12-second loop, drawn over the
  chosen road but under the names and the main bus. Counted from real
  journeys. Named in `LONG_MOTION_ALLOWED`; reduced motion parks them.
- **38. The headline ends on the chosen city, on a black label** ("Send it
  with someone already going to Lahore"). Until someone presses or tabs into
  the hero (the finder or the map), the city moves on every 4 seconds from
  Islamabad, and the finder, the map and the link follow it, so they still
  always show the same route. It waits while the hero is off screen or the
  tab is hidden. A new city slides up into the label in 300ms. Reduced
  motion: no rotating, it names the chosen city. On desktop the headline is
  5.2rem (was 6.6rem) so it stays on two lines and "Find a carrier" stays on
  the first screen at 1365 × 688.
  Why: it shows at once that the service covers many cities, and the map
  becomes a small live demo of the finder.
  <!-- 2026-11-30: "alright then do 38, leave 39 and do 40" -->
- **40. "Leaving from" chooses where "Routes we cover" starts.** A row of
  the eight city codes (Plex Mono, square, thin ink border, the chosen one
  filled ink, 44px tall) sits under the line below the heading. Picking one
  redraws the list, the count, the tags and the scroll road as the seven
  routes from that city. The departure-board ticker keeps the Islamabad
  routes.
  Why: the line already said any two of the eight cities work, but the list
  only showed Islamabad.
- **45. Each city with an open trip gets a "next trip" chip on the Home
  map.** A small ink chip (square corners, a small bus outline, Plex Mono
  13px in the surface colour) says when the earliest open trip leaves that
  city: "Today 9 PM", "Tomorrow 7 AM" or "Fri 7 AM", in Pakistan time. Each
  city has a fixed spot clear of the roads, names, code tags and signs
  (`chip` in `CITIES`, `src/components/HeroMap.jsx`). A city with no open
  trip gets no chip, never a made-up time. No red: it is information, not
  money or a warning. The map's description reads the times out too.
  Why: EventBeds floats a price over each hotel; our price is the same on
  every route, so the useful thing to float is when someone is leaving.
  <!-- 2026-12-02: "do 45 and leave the rest" (EventBeds recording, ideas 45-48) -->
