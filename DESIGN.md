# RaastaShare design rules

Two parts. **The look** is the team's current taste and is meant to be changed
when the team changes its mind. **The floor** is the short list that stays
whatever the look is: it is about people being able to use the app and about
the app telling the truth. `npm run check:design` enforces only
the floor: the rules marked **(checked)**.

## The look: premium

The team chose this on 3 Dec 2026 over the earlier "Cargo label" look.
<!-- 2026-12-03: team consensus, "the premium redesign is much better" -->

- **Colour:** a cool white page, deep forest teal for text, header, bands and
  buttons, and one terracotta accent used sparingly (the route, scores, money
  held). Dark mode: charcoal, sage-teal, pale-teal buttons, coral. Buttons are
  teal because white on terracotta is only 3.7:1. Values live in the tokens in
  `src/index.css` (three layers: raw colours, meaning, component).
- **Type:** Bricolage Grotesque for headings, Geist for text, JetBrains Mono
  for codes only. Tight tracking on big type, slightly open on small.
- **Shape:** corners follow size. Large surfaces round (20px), controls tighter
  (10px), tags and dots round. Rows with thin dividers before boxed cards; a
  card only when it holds one object or one decision.
- **Layout:** one bold moment per page, the rest quiet. Lots of empty space.
  Centred or left-aligned, whichever suits the content.
- **Home:** an oversized RaastaShare wordmark with a phone showing the selected
  journey floating over it. Both stay: the wordmark runs edge to edge and the
  phone overlaps it. The real route finder (From, To, "Find a carrier", one
  frosted dock with chevrons on the two fields and the coral button) must be
  easier to spot than anything pictured inside the phone, which only shows
  results, never fields or buttons. Five-second test: show the desktop hero and
  ask "where would you change Lahore to another city?"; if they do not point at
  the dock, change it.
- **Home at 1365 x 688 (default zoom):** both selected cities and "Find a
  carrier" are on the first screen together, under the header and the demo bar.
  The hero height follows the screen (at most 51rem), the phone is cropped by the
  hero's bottom edge rather than pushing the finder down, and the corner facts
  sit level with the dock.
- **Home at 390px:** headline, then the finder, then the wordmark and phone.
  Nothing sits between the headline and the finder. The corner facts are hidden.
- **Hierarchy:** give the most decision-relevant detail the strongest weight.
  On Matches, say why one carrier is featured (its score and the four checks).
  On Delivery, make the handoff code large when the person needs to use it, and
  quieter when they do not.
- **Buttons:** teal for the main action on light pages and forms. One exception:
  the coral "Find a carrier" button on the Home hero, because it stands out
  against deep teal. Its text is dark (`#1A1A1A`, 4.5:1 or more against the
  actual fill), never white.
- **Materials:** frosted glass is allowed for floating controls (the Home
  finder, the header and the phone tab bar) and nowhere else. Shadows come from
  one light, upper left.
- **Motion:** one living moment per page (on Home, the phone drifts). Everything
  else only answers something the person did, and takes under half a second.
  No scroll-reveals, no page-change animation, no looping decoration.
- **Words:** plain and specific. No marketing phrases. No small all-caps labels,
  no label above every heading, no arrows on buttons, no dots between words. Caps and marketing phrases are **(checked)**.

## The floor: always true

### People can use it
- Text is at least 4.5:1 against its background, in light and dark.
- Every control works by keyboard and shows a visible focus ring. Touch targets
  are at least 44px.
- Reduced motion, reduced transparency and more contrast are respected: glass
  becomes solid, motion becomes a plain change.
- Design and check at 390px first. With larger text the page scrolls. Nothing a
  person needs to read or press is ever cut off or hidden to keep a button on
  screen; only decorative art (the Home phone) may be cropped.
- The main action stays on the first screen at 1365 x 688 (see Home above).
- A button never wraps a long name: names over 20 characters become the role
  ("Request this carrier"). Names are at most 60 characters.

- In dark mode the phone outline, field edges and the main button stay
  distinguishable from the page: give the phone a lighter body and a visible
  edge, never near-black on near-black.

### The app tells the truth
- Any figure we have not measured is labelled "our estimate" (the courier price
  and the "about eight steps").
- Wherever payment is explained it says payments are simulated in this student
  prototype. A fee figure is labelled "Simulated fee" where there is no room
  for the sentence.
- The About page says exactly what the code sends elsewhere (Make.com and the
  Google Sheet, Gemini, PostHog). Adding a tracker, cookie or endpoint updates
  About and the README in the same change.
- Numbers, counts and times come from the data, never typed in. No time or price
  is made up to fill a space.
- Every standalone number says what it means and belongs to the selected trip.
  Its caption is as easy to read as the figure (the hero's "Simulated fee" and "Road
  time"), and the figure only shows when the trip data supports it.
- The route finder, the phone and the "Find a carrier" link always show the same
  two cities.

### The code stays tidy
- Never write a raw hex colour in a component; use a token. **(checked)**
- Icons come from `src/components/Icons.jsx`, not emoji. **(checked)**
- No marketing phrases in the text. **(checked)**
- Senders and carriers see only their own pages; a new page declares who it is
  for in `NAV_ITEMS` (`src/components/Layout.jsx`). Admin shows only to admins.
- The phone tab bar has at most five tabs, each with its whole label and a
  target of 44px or more. A sixth destination moves into the footer; it is never
  squeezed in by shrinking the text.
- Anything positioned inside the phone preview (its camera cutout) is anchored to
  the phone, so it stays on the phone when the layout moves it.
- The data never waits for an animation: a change applies at once and the
  animation catches up.



Reference screenshots for the Home rules (the approved hero):

- Desktop 1365 x 688: [light](docs/design/hero-1365-light.png), [dark](docs/design/hero-1365-dark.png)
- Mobile 390: [light](docs/design/hero-390-light.png), [dark](docs/design/hero-390-dark.png)
- Mobile 390, top of Home: [light](docs/design/mobile-390-top-light.png), [dark](docs/design/mobile-390-top-dark.png)
- Mobile 390, phone and cutout: [light](docs/design/mobile-390-phone-light.png), [dark](docs/design/mobile-390-phone-dark.png)
