// Home page: choose whether you are sending a parcel or carrying one.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { BASE_FEE, FEE_PER_KG, COURIER_FEE, CITIES, CITY_CODES, PROHIBITED, MAX_CODE_TRIES, tripHours } from '../data/constants.js'
import { calculatePrice, savingPercent } from '../lib/pricing.js'
import { formatPKR, roadTime } from '../lib/format.js'
import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from '../components/Icons.jsx'
import RouteCodes from '../components/RouteCodes.jsx'
import { findMatches, isAvailable } from '../lib/matching.js'
import ParcelPass from '../components/ParcelPass.jsx'
import { createSampleData } from '../data/sampleData.js'
import RouteJoin from '../components/RouteJoin.jsx'
import { firstWithRole } from '../lib/profile.js'
import { prefersReducedMotion } from '../lib/motion.js'
import { CodeStickers, CountUp, CursorLabel, InkFill, LineByLine, RouteTicker, ScrollRoad, TornCover, usePageFade, useParallax, useReducedMotion } from '../components/HomeMotion.jsx'
// Dev-only (break-ui): worst-case data and its switch. Left out of the
// production build, where import.meta.env.DEV is false.
import { HOME_FIXTURES } from '../dev/homeFixtures.js'
import DataToggle from '../dev/DataToggle.jsx'
// Photo from Wikimedia Commons (credit under the photo and in the README),
// printed as a halftone in label black on kraft (light) and the reverse (dark).
import terminalPrintLight from '../assets/home/photo-daewoo-terminal-halftone-light.png'
import terminalPrintDark from '../assets/home/photo-daewoo-terminal-halftone-dark.png'
import terminalPhoto from '../assets/home/photo-daewoo-terminal.webp'

// The demo case from the proposal.
const DEMO_KG = 5

// The trust strip under the hero: three things the app really does, each
// checked in the code (matching.js runs four rules; Delivery.jsx makes a
// pickup and a delivery code and holds the fee until the second one).
// Thin rules between them, no boxes.
const TRUST = [
  { fact: 'Four checks on every carrier', detail: 'Route, timing, space and vehicle, before anyone is ranked.' },
  { fact: 'A code at each end', detail: 'The carrier enters a pickup code, then a delivery code.' },
  { fact: 'Money held until delivery', detail: 'The fee is released only when the delivery code is entered. Payments are simulated in this student prototype.' },
]

function TrustStrip({ items }) {
  return (
    <ul data-testid="trust-strip"
      className="trust-strip mt-10 grid divide-y divide-line border-y border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {items.map(({ fact, detail }) => (
        <li key={fact} className="min-w-0 py-4 sm:px-5 sm:first:pl-0">
          <p className="font-bold text-ink">{fact}</p>
          {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
        </li>
      ))}
    </ul>
  )
}

// "Routes we cover": one city to each of the other seven, built from the
// city list and city codes in src/data/constants.js. Islamabad first; idea 40
// lets people pick another starting city. Each row opens the Send page with
// that route already chosen (#/sender/ISB-KHI; see routeFromAddress in
// Sender.jsx). A route missing a code opens the Send page on its usual route.
const HUB = 'Islamabad'
const routesFrom = (from) => CITIES.filter((city) => city !== from).map((to) => ({
  from, to, fromCode: CITY_CODES[from], toCode: CITY_CODES[to], hours: tripHours(from, to),
}))
const ROUTES = routesFrom(HUB)

// Idea 40 (from Dribbble's row of tabs over its grid): a row of the eight
// city codes chooses where "Routes we cover" starts from. The chosen one is
// filled ink, like the tags on the map.
function LeavingFrom({ value, onChange }) {
  return (
    <div role="group" aria-label="Leaving from" className="mt-5 flex flex-wrap items-center gap-2" data-testid="leaving-from">
      <span className="mr-1 font-bold text-ink" aria-hidden="true">Leaving from</span>
      {CITIES.map((city) => (
        <button key={city} type="button" aria-pressed={city === value} aria-label={city} title={city}
          onClick={() => onChange(city)} data-testid={`leaving-${CITY_CODES[city]}`}
          className={`min-h-11 min-w-11 rounded-control border-2 border-ink px-2.5 font-mono text-[0.95rem] font-semibold transition-colors
                      duration-(--dur-press) ease-[var(--ease-out)] ${city === value ? 'bg-ink text-surface' : 'bg-surface text-ink hover:bg-sunk'}`}>
          {CITY_CODES[city]}
        </button>
      ))}
    </div>
  )
}

// Idea 38 (from Dribbble's headline whose last word keeps changing): until
// someone uses the route finder or the map, the hero shows a new city every
// few seconds, from Islamabad, and the headline, finder and map all follow.
// It waits while the hero is off screen or the tab is hidden, and stops for
// good once someone presses or tabs into the hero (the finder or the map).
// Off with reduced motion: the headline then names the chosen city.
const CITY_MS = 4000
const ROTATION = ROUTES.map((r) => r.to)
function useRotatingRoute(area, on, firstWait, setRoute) {
  useEffect(() => {
    const el = area.current
    if (!on || !el) return
    let visible = true
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }, { threshold: 0.3 })
      : null
    observer?.observe(el)
    const next = () => {
      if (!visible || document.hidden) return
      setRoute((r) => (r.picked || r.from !== HUB) ? r
        : { from: HUB, to: ROTATION[(ROTATION.indexOf(r.to) + 1) % ROTATION.length], changed: true, picked: false })
    }
    let interval = 0
    const start = setTimeout(() => { next(); interval = setInterval(next, CITY_MS) }, firstWait)
    const stop = () => setRoute((r) => (r.picked ? r : { ...r, picked: true }))
    el.addEventListener('pointerdown', stop)
    el.addEventListener('focusin', stop)
    return () => {
      clearTimeout(start); clearInterval(interval); observer?.disconnect()
      el.removeEventListener('pointerdown', stop)
      el.removeEventListener('focusin', stop)
    }
  }, [area, on, firstWait, setRoute])
}


// Small counts as words ("seven"), larger ones as digits.
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const inWords = (n) => WORDS[n] ?? String(n)

// A "Find a carrier" label follows the mouse over the list (motion demo 14).
// Demo 11 (a small map beside the list) was taken out: it repeated the map
// at the top of the page.
function RouteList({ routes, onChoose }) {
  const area = useRef(null)
  return (
    <div ref={area} className="relative mt-8">
    <CursorLabel area={area}>Find a carrier →</CursorLabel>
    <ul data-testid="route-list" className="border-t border-line">
      {routes.map(({ from, to, fromCode, toCode, hours }) => {
        const time = roadTime(hours)
        return (
        <li key={to}>
          <a href={fromCode && toCode ? `#/sender/${fromCode}-${toCode}` : '#/sender'} onClick={onChoose} data-testid="route-link"
            className="flex min-h-16 items-center gap-4 border-b border-line py-3 text-ink no-underline transition-colors
                       duration-(--dur-press) ease-[var(--ease-out)] hover:bg-surface/60 active:bg-sunk">
            <span className="min-w-0 flex-1">
              <span aria-hidden="true" className="block font-display text-2xl font-bold text-brand-ink">
                {/* A city without a code yet shows its name instead */}
                {fromCode || from} → {toCode || to}
              </span>
              <span className="mt-0.5 block text-sm text-muted">
                {from} to {to}{time && `, ${time} by road`}
              </span>
            </span>
            <span className="shrink-0 text-brand-ink"><ArrowRightIcon size={22} /></span>
          </a>
        </li>
        )
      })}
    </ul>
    </div>
  )
}

// One line of the price comparison: a name, a price, and a bar drawn to scale.
// It sits on the label-black band, so everything is white.
// Motion demo 3: once the torn cover has peeled away (`start`), the price
// counts up and its bar grows.
// Idea 9: the courier price is only our estimate, so it stays an outline;
// RaastaShare's exact price is solid. Motion demo 5: that solid price fills
// in with ink as the band scrolls up the screen (`band`).
function PriceRow({ name, note, price, highlight, start, band }) {
  const amount = <CountUp to={price} start={start} format={formatPKR} />
  return (
    <li>
      <div className="flex items-end justify-between gap-4">
        <p className="min-w-0">
          <span className="font-display text-2xl font-semibold sm:text-3xl">{name}</span>
          <span className="block text-on-brand-soft">{note}</span>
        </p>
        <p className="whitespace-nowrap font-display text-4xl font-bold tabular-nums leading-none sm:text-7xl">
          {highlight ? <InkFill target={band}>{amount}</InkFill> : <span className="ink-outline">{amount}</span>}
        </p>
      </div>
      <div className="mt-3 h-4 rounded-full bg-white/15" aria-hidden="true">
        <div className={`price-grow h-4 rounded-full ${highlight ? 'bg-hold' : 'bg-white/45'}`}
          style={{ width: start ? `${(price / COURIER_FEE) * 100}%` : '0%' }} />
      </div>
    </li>
  )
}

// Joins "PKR 60" with a no-break space, so a narrow screen never puts
// "PKR" at the end of one line and "60" at the start of the next.
const keepTogether = (text) => text.replace(/ /g, '\u00a0')

// A phone outline. Whatever is inside is its screen. It keeps one size
// (a fixed shape), so changing step never makes it jump. Its round corners are
// the one exception to the square label corners (rounded-phone).
function Phone({ label, children }) {
  return (
    <div className="relative mx-auto min-h-[31rem] w-full max-w-[20rem] overflow-hidden rounded-phone border-[10px] border-ink bg-paper shadow-[var(--shadow-lift)]"
      role="img" aria-label={label}>
      <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" aria-hidden="true" />
      <div className="pt-9" aria-hidden="true">{children}</div>
    </div>
  )
}

// The hero's route finder (a "where to?" box, as on booking sites): choose
// two cities and go straight to the Send page with that route filled in
// (#/sender/ISB-KHI, the same address the route list uses). The chosen
// cities live in Home, so the map and the link always agree.
// From and To are joined by a short route line (an open stop, a road and a
// filled stop), so they read as one trip.
// It sits on a flat surface, not the grainy page (DESIGN.md > Home page).
function RouteFinder({ from, to, onChange, onGo }) {
  const same = from === to
  const id = useId()
  return (
    <div className="hero-enter mt-5 max-w-md rounded-surface border border-line bg-surface p-4 [--d:110ms]" data-testid="route-picker">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
        <div className="min-w-0">
          <label className="label" htmlFor={`${id}-from`}>From</label>
          <select id={`${id}-from`} className="field" value={from} data-testid="picker-from"
            onChange={(event) => onChange(event.target.value, to)}>
            {CITIES.map((city) => <option key={city}>{city}</option>)}
          </select>
        </div>
        <RouteJoin />
        <div className="min-w-0">
          <label className="label" htmlFor={`${id}-to`}>To</label>
          <select id={`${id}-to`} className="field" value={to} data-testid="picker-to"
            onChange={(event) => onChange(from, event.target.value)}>
            {CITIES.map((city) => <option key={city}>{city}</option>)}
          </select>
        </div>
      </div>
      {/* Only a problem needs words here */}
      <p className="text-sm font-bold text-fail empty:hidden [&:not(:empty)]:mt-3" data-testid="hero-fact" aria-live="polite">
        {same ? 'Choose two different cities.' : ''}
      </p>
      {same
        ? <button type="button" className="btn btn-primary mt-3 w-full" disabled>Find a carrier</button>
        : <a href={`#/sender/${CITY_CODES[from]}-${CITY_CODES[to]}`} onClick={onGo} data-testid="picker-go"
            className="btn btn-primary mt-3 w-full gap-2 no-underline">
            Find a carrier <ArrowRightIcon size={20} />
          </a>}
    </div>
  )
}

// The pickup pass for the demo parcel (Ayesha Khan's 5 kg, carried by Bilal
// Ahmed). The code is an example; real codes are random.
// Worked out once, when the page code loads, not on every redraw.
const SAMPLE = createSampleData()
const PASS_PARCEL = SAMPLE.shipments.find((s) => s.id === 's-demo')
const PASS_JOURNEY = SAMPLE.journeys.find((j) => j.id === 'j-bilal')

// The demo parcel's real match result, from the app's own matching rules:
// the carriers who pass all four checks, best score first.
const MATCH = findMatches(PASS_PARCEL, SAMPLE.journeys).eligible

// A milestone in the demo trip: a filled tick, what happened, and a detail.
function Milestone({ title, detail }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-ink text-surface" aria-hidden="true">
        <CheckIcon size={14} />
      </span>
      <span className="min-w-0">
        <span className="block font-bold text-ink">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
    </li>
  )
}

// Step 1 on the phone: the parcel as the sender posts it.
function ParcelSummary() {
  return (
    <div className="space-y-3 px-3 pb-4">
      <p className="stamp text-ink">Your parcel</p>
      <div className="rounded-surface border border-line bg-surface p-3">
        <RouteCodes origin={PASS_PARCEL.origin} destination={PASS_PARCEL.destination} size="sm" />
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          <div><dt className="text-muted">Item</dt><dd className="font-bold">{PASS_PARCEL.itemType}</dd></div>
          <div><dt className="text-muted">Weight</dt><dd className="font-bold">{PASS_PARCEL.weightKg} kg</dd></div>
          <div className="col-span-2"><dt className="text-muted">Fee</dt>
            <dd className="font-bold">{formatPKR(calculatePrice(PASS_PARCEL.weightKg))}</dd></div>
        </dl>
      </div>
      <p className="flex items-center gap-2 text-sm text-ink">
        <span className="text-brand-ink"><CheckIcon size={16} /></span> Checked against four rules
      </p>
    </div>
  )
}

// Step 2 on the phone: the best carriers, ranked by score.
function CarrierMatch() {
  return (
    <div className="space-y-2 px-3 pb-4">
      <p className="stamp text-ink">{MATCH.length} carriers passed</p>
      {MATCH.map(({ journey, score }, index) => (
        <div key={journey.id} className={`rounded-surface border bg-surface p-3 ${index === 0 ? 'border-ink' : 'border-line'}`}>
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 truncate font-bold">{journey.carrierName}</p>
            <p className="shrink-0 font-display text-xl font-bold tabular-nums">{Math.round(score.total)}<span className="text-sm text-muted">/100</span></p>
          </div>
          <p className="text-sm text-muted">{journey.vehicleType}, {journey.spareKg} kg spare</p>
          {index === 0 && <p className="stamp mt-1 text-sm text-brand-ink">Best match</p>}
        </div>
      ))}
    </div>
  )
}

// The three steps of a delivery, in order (from the proposal: Submit, Accept,
// Verify). Each has the small piece of the real app that explains it, and
// the trip's milestones sit with the step they belong to.
const STEPS = [
  {
    label: 'Submit',
    title: 'Post the parcel',
    text: 'Say what it is, where it is going and when it must leave. Every carrier on that route is checked against four rules straight away.',
    phone: 'A phone showing a posted 5 kg parcel from Islamabad to Lahore, fee PKR 500',
    screen: <ParcelSummary />,
    milestones: [],
  },
  {
    label: 'Accept',
    title: 'Pick a carrier',
    text: 'Carriers who pass all four rules are ranked by a score out of 100. Once both sides accept, the fee is held safely by RaastaShare. Payments are simulated in this student prototype.',
    phone: `A phone showing ${MATCH.length} carriers ranked by score, ${MATCH[0]?.journey.carrierName} first`,
    screen: <CarrierMatch />,
    milestones: [{ title: 'Carrier matched', detail: `${MATCH[0]?.journey.carrierName}, best of ${MATCH.length}` }],
  },
  {
    label: 'Verify',
    title: 'Codes, not phone calls',
    text: 'The parcel gets a pass. The carrier enters the pickup code at the door and the delivery code at the other end. Only then is the money released.',
    phone: 'A phone showing a RaastaShare pickup pass from Islamabad to Lahore, code 4827',
    screen: (
      <div className="px-2 pb-3">
        <ParcelPass kind="Pickup" code="4827" shipment={PASS_PARCEL} journey={PASS_JOURNEY} note="Example pass" />
      </div>
    ),
    milestones: [
      { title: 'Picked up', detail: 'Code checked at the door' },
      { title: 'Delivered in Lahore', detail: `${formatPKR(calculatePrice(DEMO_KG))} paid to the carrier` },
    ],
  },
]

// "How it works": one phone that stays in place, and three step buttons
// (a tab list: Tab reaches the chosen step, the arrow keys move between
// steps, and Enter or Space choose one). Changing step swaps only the
// phone's screen, with a short fade (.step-swap); the text and milestones
// change with it. On phones the buttons sit right above the phone.
// Motion demo 4: while it is on screen, the walkthrough moves to the next
// step by itself every few seconds, with a red line filling under the chosen
// step to show when. It waits while the pointer or keyboard focus is inside,
// and stops for good once someone picks a step. Off with reduced motion.
const STEP_MS = 5000
// Idea 16 (and motion demo 6): dots beside the pickup pass, each pulsing
// twice to say "tap me". Tapping one opens a short note about that part of
// the pass; Tab reaches them and Enter or Space opens them.
const PASS_NOTES = [
  { at: 'top-[38%]', label: 'Who is carrying it?', note: `The carrier passed all four checks for this trip. Their name is on the pass, so you know who to hand it to.`, testId: 'pass-dot-carrier' },
  { at: 'top-[66%]', label: 'What is the pickup code for?', note: 'The carrier types this code at pickup. No phone call needed.', testId: 'pass-dot' },
]
function PassDot({ at, label, note, testId }) {
  const [open, setOpen] = useState(false)
  return (
    <span className={`absolute -right-3 ${at} z-10 sm:-right-4`}>
      <button type="button" className="pass-dot relative grid size-7 cursor-pointer place-items-center rounded-full border-2 border-ink bg-surface"
        aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)} data-testid={testId}>
        <span className="size-2 rounded-full bg-ink" />
      </button>
      {open && (
        <span role="note" className="absolute right-9 top-0 w-52 rounded-control border-[1.5px] border-ink bg-surface px-3 py-2 text-sm text-ink step-swap">
          {note}
        </span>
      )}
    </span>
  )
}

function Walkthrough() {
  const [current, setCurrent] = useState(0)
  const tabs = useRef([])
  const lines = useRef([])
  const box = useRef(null)
  const id = useId()
  const step = STEPS[current]
  const reduced = useReducedMotion()
  const [auto, setAuto] = useState(true)
  const held = useRef(false)
  const visible = useRef(false)
  useEffect(() => {
    const el = box.current
    if (!el || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => { visible.current = entry.isIntersecting }, { threshold: 0.4 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    lines.current.forEach((line) => { if (line) line.style.width = '0%' })
    if (!auto || reduced) return
    let frame = 0
    let elapsed = 0
    let last = performance.now()
    const tick = (now) => {
      const gap = now - last
      last = now
      if (!held.current && visible.current) elapsed += gap
      const line = lines.current[current]
      if (line) line.style.width = `${Math.min(100, (elapsed / STEP_MS) * 100)}%`
      if (elapsed >= STEP_MS) { setCurrent((c) => (c + 1) % STEPS.length); return }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [current, auto, reduced])
  const choose = (index) => { setAuto(false); setCurrent(index) }
  const onKeyDown = (event) => {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    let next = move === undefined ? null : (current + move + STEPS.length) % STEPS.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = STEPS.length - 1
    if (next === null) return
    event.preventDefault()
    choose(next)
    tabs.current[next]?.focus()
  }
  return (
    <div ref={box} className="mt-8 grid gap-6 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-16" data-testid="walkthrough"
      onPointerEnter={() => { held.current = true }} onPointerLeave={() => { held.current = false }}
      onFocus={() => { held.current = true }} onBlur={() => { held.current = false }}>
      <div className="contents lg:block">
        <div role="tablist" aria-label="Steps" onKeyDown={onKeyDown}
          className="order-1 grid grid-cols-3 gap-px border-y border-line bg-line lg:grid-cols-1">
          {STEPS.map((s, index) => {
            const chosen = index === current
            return (
              <button key={s.label} type="button" role="tab" id={`${id}-tab-${index}`} aria-selected={chosen}
                aria-controls={`${id}-panel`} tabIndex={chosen ? 0 : -1} data-testid="step-tab"
                ref={(el) => { tabs.current[index] = el }} onClick={() => choose(index)}
                className={`relative flex min-h-14 min-w-0 cursor-pointer flex-col items-start justify-center gap-0.5 px-3 py-2 text-left lg:justify-start transition-colors
                            duration-(--dur-press) ease-[var(--ease-out)] lg:flex-row lg:items-baseline lg:gap-3 lg:px-4 lg:py-4
                            ${chosen ? 'bg-surface text-ink shadow-[inset_0_4px_0_var(--color-hold)] lg:shadow-[inset_4px_0_0_var(--color-hold)]' : 'bg-paper text-muted hover:bg-surface active:bg-sunk'}`}>
                <span className="font-display text-lg font-bold tabular-nums">0{index + 1}</span>
                <span className="min-w-0">
                  <span className="block font-display text-lg font-bold lg:text-2xl">{s.label}</span>
                  <span className="hidden text-sm lg:block">{s.title}</span>
                </span>
                {auto && !reduced && (
                  <span aria-hidden="true" ref={(el) => { lines.current[index] = el }}
                    className="absolute bottom-0 left-0 h-[3px] bg-hold" style={{ width: '0%' }} />
                )}
              </button>
            )
          })}
        </div>
        <div className="order-3 lg:mt-8" data-testid="step-text">
          <h3 className="text-3xl font-bold sm:text-5xl">{step.title}</h3>
          <p className="mt-3 max-w-md text-lg text-muted">{step.text}</p>
          {step.milestones.length > 0 && (
            <ul className="mt-5 max-w-md space-y-3" data-testid="step-milestones">
              {step.milestones.map((m) => <Milestone key={m.title} {...m} />)}
            </ul>
          )}
        </div>
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${current}`} className="order-2 lg:order-none">
        <div className="relative mx-auto w-full max-w-[20rem]">
          <Phone label={step.phone}>
            <div key={current} className="step-swap">{step.screen}</div>
          </Phone>
          {current === STEPS.length - 1 && PASS_NOTES.map((dot) => <PassDot key={dot.testId} {...dot} />)}
        </div>
      </div>
    </div>
  )
}

// Common questions, as plain rows with a thin line between them and no box
// around each one. Every answer says what the app really does (the checks
// in matching.js, the codes and held payment in Delivery.jsx, the chat).
const QUESTIONS = [
  { q: 'What can I send?', a: (
    <p>Documents, small parcels, fragile items, perishables and bulky items, as long as they suit the carrier's vehicle and fit the space they have spare. The things that can never go are listed under &ldquo;What can&rsquo;t go&rdquo; above.</p>
  ) },
  { q: 'How is the carrier chosen?', a: (
    <p>Every carrier on your route is checked for route, timing, space and vehicle. Those who pass all four are ranked by a score out of 100. Star ratings are shown beside each name, but they do not change the score.</p>
  ) },
  { q: 'Who holds the money?', a: (
    <p>Once you and the carrier both accept, RaastaShare holds the fee. The carrier is paid only when they enter the delivery code at the other end. Payments are simulated in this student prototype.</p>
  ) },
  { q: 'What if something goes wrong?', a: (
    <p>Before pickup, either of you can cancel and the fee goes back to the sender. If either of you reports a problem, or {MAX_CODE_TRIES} wrong codes are entered, the fee is frozen until an admin decides who gets it.</p>
  ) },
  { q: 'Do I have to share my phone number?', a: (
    <p>No. You and the carrier agree where and when to meet in the delivery's messages, which only the two of you and the admin can read.</p>
  ) },
]

// Idea 18: a small square box with how many items a list has, beside its
// heading. The number is counted from the list itself, so it is never wrong.
function CountBox({ count, what }) {
  return (
    <span className="ml-3 inline-grid min-w-[1.6em] place-items-center rounded-control border-2 border-ink px-1.5 align-middle font-display text-[0.45em] leading-[1.5] tabular-nums"
      data-testid="count-box">
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">({count} {what})</span>
    </span>
  )
}

// Idea 14: what can never be sent, as its own short section in two columns
// with thin lines (the same list senders tick on the Send page).
function CantGo() {
  return (
    <section id="cant-go" className="scroll-mt-24" data-testid="cant-go">
      <h2 className="text-4xl font-bold sm:text-6xl">What can&rsquo;t go</h2>
      <p className="mt-2 max-w-2xl text-lg text-muted">
        Never send any of these. Every sender ticks this list before a parcel is posted.
      </p>
      <ul className="mt-6 grid border-t border-line sm:grid-cols-2 sm:gap-x-10">
        {PROHIBITED.map((line) => (
          <li key={line} className="flex min-h-14 items-center gap-3 border-b border-line py-3 text-lg font-bold">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-control bg-ink text-sm text-paper">&times;</span>
            {line.replace(/^No (.)/, (_, first) => first.toUpperCase())}
          </li>
        ))}
      </ul>
    </section>
  )
}

// Idea 12: on desktop the heading and a next step sit on the left and the
// questions on the right; phones keep one column.
function Questions() {
  return (
    <div className="max-w-3xl border-t border-line lg:mt-0" data-testid="questions">
      {QUESTIONS.map(({ q, a }) => (
        <details key={q} className="rule-details group border-b border-line">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold text-ink [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDownIcon size={20} className="shrink-0 transition-transform duration-(--dur-base) ease-[var(--ease-out)] group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="max-w-[65ch] pb-4 text-muted">{a}</div>
        </details>
      ))}
    </div>
  )
}

// A photo that fades in once it has loaded (.photo-fade), instead of popping
// in. A photo that fails to load also counts as done, so nothing waits on it.
function FadeInPhoto({ className = '', ...props }) {
  const [loaded, setLoaded] = useState(false)
  // Already in the browser's cache: done before React could listen for it.
  const checkCached = useCallback((img) => { if (img?.complete) setLoaded(true) }, [])
  return (
    <img ref={checkCached} {...props} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)}
      className={`photo-fade ${loaded ? 'is-loaded' : ''} ${className}`} />
  )
}

// Credit line for a Wikimedia Commons photo (the licences ask for one).
function PhotoCredit({ author, licence, licenceUrl, source, className = '', tone = 'text-muted' }) {
  return (
    <p className={`text-xs ${tone} ${className}`}>
      Photo: {author}, <a href={licenceUrl} rel="noopener noreferrer" className="underline">{licence}</a>, via{' '}
      <a href={source} rel="noopener noreferrer" className="underline">Wikimedia Commons</a> (cropped, printed as a halftone).
    </p>
  )
}

// "Already on the road": the photo moves a little slower than the page
// (motion demo 13). Hidden on phones (below sm): it adds length, not information.
function PhotoBand() {
  const moving = useRef(null)
  useParallax(moving)
  // Idea 34 (from the Lando Norris site): with a mouse, a round lens follows
  // the pointer and shows the real photo through the halftone print. The
  // position goes straight into CSS variables (no React redraw); the colour
  // photo stays hidden until the lens is in use. Touch and reduced motion
  // keep the plain print.
  const lens = (e) => {
    const box = moving.current
    if (!box || e.pointerType !== 'mouse' || prefersReducedMotion()) return
    const r = box.getBoundingClientRect()
    box.style.setProperty('--lx', `${e.clientX - r.left}px`)
    box.style.setProperty('--ly', `${e.clientY - r.top}px`)
    box.dataset.lens = 'on'
  }
  const lensOff = () => { if (moving.current) delete moving.current.dataset.lens }
  return (
    <section className="hidden overflow-clip rounded-surface bg-brand text-white sm:grid lg:grid-cols-2" data-testid="photo-terminal">
      {/* Idea 32: the photo opens from a narrow strip to full width as it
          scrolls into view (.photo-open in src/index.css). The band clips with
          overflow-clip, not -hidden: a hidden one would count as its own
          scroll box and the reveal would never run. */}
      <div className="photo-open relative aspect-[4/3] overflow-hidden lg:aspect-auto">
        <div ref={moving} className="photo-lens absolute inset-0 will-change-transform" onPointerMove={lens} onPointerLeave={lensOff}>
          <img src={terminalPhoto} width="1280" height="960" loading="lazy" alt="" aria-hidden="true"
            className="lens-photo absolute inset-0 size-full object-cover" />
          {[[terminalPrintLight, 'shot-light'], [terminalPrintDark, 'shot-dark']].map(([src, theme]) => (
            <FadeInPhoto key={theme} src={src} width="1280" height="960" loading="lazy"
              alt="Travellers carrying bags outside the Daewoo Express bus terminal in Bahawalpur"
              className={`${theme} relative size-full object-cover`} />
          ))}
          <span aria-hidden="true" className="lens-ring pointer-events-none absolute rounded-full" />
        </div>
        {/* Idea 21: crop marks inside the corners, like the frame round the
            Home map. They stay still while the photo moves. */}
        {['left-3 top-3 border-l-2 border-t-2', 'right-3 top-3 border-r-2 border-t-2',
          'bottom-3 left-3 border-b-2 border-l-2', 'bottom-3 right-3 border-b-2 border-r-2'].map((corner) => (
          <span key={corner} aria-hidden="true" className={`photo-corner pointer-events-none absolute size-6 ${corner}`} />
        ))}
      </div>
      <div className="self-center px-5 py-9 sm:px-12 sm:py-14">
        <h2 className="text-4xl font-bold sm:text-6xl">Already on the road</h2>
        <p className="mt-4 max-w-md text-lg text-on-brand-soft">
          People travel between Pakistan's cities every day with room to spare. RaastaShare puts it to use.
        </p>
        <PhotoCredit className="mt-6 [&_a]:text-white" tone="text-on-brand-soft" author="Ammarkh" licence="CC BY-SA 3.0"
          licenceUrl="https://creativecommons.org/licenses/by-sa/3.0/"
          source="https://commons.wikimedia.org/wiki/File:BahawalpurDaewoo.JPG" />
      </div>
    </section>
  )
}

// "What it costs" on its black band: a torn kraft cover peels off the first
// time it is on screen (motion demo 7), then the prices count up and their
// bars grow (demo 3); the courier estimate fills with ink on scroll (demo 5).
function CostBand() {
  const band = useRef(null)
  const [start, setStart] = useState(false)
  return (
    <section ref={band} className="relative overflow-hidden rounded-surface bg-brand px-5 py-9 text-white sm:px-12 sm:py-14" data-testid="cost-band">
      <TornCover target={band} onDone={() => setStart(true)} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-bold sm:text-6xl">What it costs</h2>
          <p className="mt-2 text-lg text-on-brand-soft">A {DEMO_KG} kg parcel from Islamabad to Lahore</p>
        </div>
        <span className="rounded-control bg-hold px-5 py-1.5 font-display text-2xl font-bold text-on-hold"
          data-testid="saving-badge">
          Save {savingPercent(DEMO_KG)}%<span className="ml-2 text-lg font-semibold">our estimate</span>
        </span>
      </div>
      <ul className="mt-9 space-y-9">
        <PriceRow name="Courier" note="Our estimate of a typical quote" price={COURIER_FEE} start={start} band={band} />
        <PriceRow name="RaastaShare" highlight price={calculatePrice(DEMO_KG)} start={start} band={band}
          note={`${keepTogether(formatPKR(BASE_FEE))} base + ${keepTogether(formatPKR(FEE_PER_KG))} × ${DEMO_KG}\u00a0kg`} />
      </ul>
    </section>
  )
}

// Idea 27: round initials of the carriers who have posted trips, and how
// many there are. Counted from the journeys the app can see (the demo data
// in the demo, real accounts on the live site); with none, nothing shows.
// Initials, never photos; at most six circles, then "+N".
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
function Carriers({ journeys }) {
  const names = [...new Set(journeys.map((j) => j.carrierName).filter(Boolean))]
  if (names.length === 0) return null
  const shown = names.slice(0, 6)
  const more = names.length - shown.length
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="carrier-stack">
      <span className="flex" aria-hidden="true">
        {shown.map((name, i) => (
          <span key={name} className={`grid size-10 place-items-center rounded-full border-2 border-ink bg-surface font-mono text-[0.8rem] font-semibold text-ink ${i ? '-ml-1.5' : ''}`}>
            {initials(name)}
          </span>
        ))}
        {more > 0 && (
          <span className="-ml-1.5 grid size-10 place-items-center rounded-full border-2 border-ink bg-ink font-mono text-[0.8rem] font-semibold text-paper">+{more}</span>
        )}
      </span>
      <span className="font-bold">
        {names.length === 1 ? '1 carrier has' : `${names.length} carriers have`} posted trips
      </span>
    </div>
  )
}

// Idea 6: on phones, once the route finder has scrolled off the top, a slim
// black bar with the chosen route and "Find a carrier" sits just above the
// tab bar. It goes again when the closing section (which has its own
// buttons) comes on screen, and stays gone below it. It just appears: no
// slide. Hidden from md up, where the header menu is always there.
function usePinnedBar() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const finder = document.querySelector('[data-testid="route-picker"]')
    const closing = document.querySelector('[data-testid="closing-split"]')
    if (!finder || !closing || !('IntersectionObserver' in window)) return
    const state = { pastFinder: false, nearClosing: false }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const above = !entry.isIntersecting && entry.boundingClientRect.top < 0
        if (entry.target === finder) state.pastFinder = above
        else state.nearClosing = entry.isIntersecting || above
      }
      setShow(state.pastFinder && !state.nearClosing)
    })
    observer.observe(finder)
    observer.observe(closing)
    return () => observer.disconnect()
  }, [])
  return show
}
function PinnedFinder({ from, to, onGo }) {
  const show = usePinnedBar()
  if (!show || from === to) return null
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5625rem+env(safe-area-inset-bottom))] z-10 bg-brand text-white md:hidden" data-testid="pinned-finder">
      <div className="safe-x flex items-center justify-between gap-3 py-2">
        <p className="min-w-0 font-mono font-semibold" aria-label={`${from} to ${to}`}>
          {CITY_CODES[from]} &rarr; {CITY_CODES[to]}
        </p>
        <a href={`#/sender/${CITY_CODES[from]}-${CITY_CODES[to]}`} onClick={onGo}
          className="btn btn-secondary shrink-0 gap-2 no-underline">
          Find a carrier
        </a>
      </div>
    </div>
  )
}

// Idea 23: "Where your money goes", four line drawings joined by dashed
// arrows (money held, pickup code, delivery code, carrier paid), and a loop
// underneath for the ratings both people leave. The order is the real order
// in Delivery.jsx. Ink lines on kraft; one red dot for the money held.
const MONEY_STEPS = [
  { title: 'Money held', text: 'Both of you accept. RaastaShare holds the fee; the carrier cannot touch it yet.', icon: 'held' },
  { title: 'Pickup code', text: 'The carrier types the pickup code at the door. The parcel is on its way.', icon: 'pickup' },
  { title: 'Delivery code', text: 'At the other end the receiver reads out the delivery code.', icon: 'delivery' },
  { title: 'Carrier paid', text: 'Only now is the fee released to the carrier.', icon: 'paid' },
]
function MoneyIcon({ kind }) {
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' }
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" className="shrink-0 text-ink">
      {kind === 'held' && (<>
        <rect x="10" y="22" width="44" height="30" {...line} />
        <path d="M10 30h44M32 22v8" {...line} />
        <circle cx="48" cy="16" r="6" className="fill-hold" />
      </>)}
      {kind === 'pickup' && (<>
        <rect x="18" y="6" width="28" height="52" {...line} />
        <text x="32" y="36" textAnchor="middle" className="fill-current font-mono text-[10px] font-semibold">4827</text>
      </>)}
      {kind === 'delivery' && (<>
        <path d="M10 30 32 12l22 18v24H10z" {...line} />
        <rect x="26" y="38" width="12" height="16" {...line} />
      </>)}
      {kind === 'paid' && (<>
        <rect x="8" y="18" width="48" height="30" {...line} />
        <circle cx="32" cy="33" r="7" {...line} />
        <path d="M14 24h4M46 42h4" {...line} />
      </>)}
    </svg>
  )
}
function MoneyFlow() {
  return (
    <section data-testid="money-flow">
      <h2 className="text-4xl font-bold sm:text-6xl">Where your money goes</h2>
      <p className="mt-2 max-w-2xl text-lg text-muted">
        Four steps, always in this order. Payments are simulated in this student prototype.
      </p>
      <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {MONEY_STEPS.map(({ title, text, icon }, index) => (
          <li key={title} className="relative">
            <div className="flex items-center gap-3">
              <MoneyIcon kind={icon} />
              {/* Dashed arrow to the next step (desktop, where they sit in a row) */}
              {index < MONEY_STEPS.length - 1 && (
                <svg aria-hidden="true" className="hidden h-4 min-w-0 flex-1 text-ink lg:block" viewBox="0 0 100 16" preserveAspectRatio="none">
                  <path d="M0 8h92" stroke="currentColor" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
                  <path d="M90 2l8 6-8 6" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                </svg>
              )}
            </div>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold">{index + 1}.</span>
              <span className="font-display text-2xl font-bold">{title}</span>
            </p>
            <p className="mt-1 text-muted">{text}</p>
          </li>
        ))}
      </ol>
      {/* The loop: ratings from this trip help the next sender choose */}
      <div className="mt-8 flex items-center gap-3 border-t-2 border-dashed border-line pt-4 text-lg">
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" className="shrink-0 text-ink">
          <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p><strong>Then both of you rate the trip,</strong> which helps the next sender choose a carrier.</p>
      </div>
    </section>
  )
}

// The departure-board ticker (motion demo 12): every route from the list,
// with its road time.
const tickerItems = (routes) => routes.map(({ from, to, fromCode, toCode, hours }) => ({
  key: to, codes: `${fromCode || from} → ${toCode || to}`, time: roadTime(hours) ?? '',
}))

// The intro (headline rising, routes drawing, parcel ride) plays on the first
// visit to Home only; coming back shows the finished picture straight away.
// Remembered for this browser tab. If storage is blocked, it simply plays.
// Premium hero (3 Dec 2026): the name set as one giant line edge to edge, the
// phone floating over it, the fee and road time pinned to the corners, and
// the route finder as a single frosted dock. The phone's slow drift is the
// only motion in the hero. The cities come from the same `route` as before,
// so the phone, the corners and the "Find a carrier" link always agree.
function HeroDock({ from, to, onChange, onGo }) {
  const same = from === to
  const id = useId()
  return (
    <div className="hero-dock" data-testid="route-picker">
      <div className="hero-dock-field">
        <label htmlFor={`${id}-from`}>From</label>
        <select id={`${id}-from`} value={from} data-testid="picker-from" onChange={(event) => onChange(event.target.value, to)}>
          {CITIES.map((city) => <option key={city}>{city}</option>)}
        </select>
      </div>
      <div className="hero-dock-field">
        <label htmlFor={`${id}-to`}>To</label>
        <select id={`${id}-to`} value={to} data-testid="picker-to" onChange={(event) => onChange(from, event.target.value)}>
          {CITIES.map((city) => <option key={city}>{city}</option>)}
        </select>
      </div>
      {same
        ? <button type="button" className="hero-dock-go" disabled>Find a carrier</button>
        : <a href={`#/sender/${CITY_CODES[from]}-${CITY_CODES[to]}`} onClick={onGo} data-testid="picker-go" className="hero-dock-go">Find a carrier</a>}
      <p className="hero-dock-note" data-testid="hero-fact" aria-live="polite">{same ? 'Choose two different cities.' : ''}</p>
    </div>
  )
}

function HeroPremium({ route, onChange, onGo }) {
  const hours = tripHours(route.from, route.to)
  const fee = formatPKR(calculatePrice(DEMO_KG))
  return (
    <section className="hero-premium" data-testid="hero">
      <div className="hero-giant" aria-hidden="true">RaastaShare</div>
      <h1 className="hero-corner hero-tl">Send it with someone already going to {route.to}</h1>
      <p className="hero-corner hero-tr">RaastaShare matches your parcel with a traveller on the same intercity route who has space to spare.</p>
      <div className="hero-phone" role="img" aria-label={`Example match for a parcel from ${route.from} to ${route.to}`}>
        <div className="hero-phone-screen" aria-hidden="true">
          <span className="stamp rounded-control bg-brand-tint px-2 py-1 text-brand-ink">Best match</span>
          <div className="rounded-surface border border-line bg-surface p-3">
            <RouteCodes origin={route.from} destination={route.to} size="sm" />
            <p className="mt-2 flex justify-between text-sm text-muted"><span>{DEMO_KG} kg parcel</span><b className="text-ink">{fee}</b></p>
          </div>
          {MATCH.slice(0, 2).map(({ journey }, index) => (
            <div key={journey.id} className="rounded-surface border border-line bg-surface p-3">
              <p className="font-bold">{journey.carrierName}</p>
              <p className="text-sm text-muted">{journey.vehicleType}, {journey.spareKg} kg spare{index === 0 ? ', best match' : ''}</p>
            </div>
          ))}
          <p className="flex items-center gap-2 rounded-surface bg-brand p-3 text-sm text-white"><CheckIcon size={16} /> Checked against four rules</p>
        </div>
      </div>
      <dl className="hero-corner hero-bl"><dt>Simulated fee</dt><dd>{fee}</dd><dd className="hero-sm">held until delivery</dd></dl>
      <dl className="hero-corner hero-br"><dt>Road time</dt><dd>{hours ? (hours < 1 ? `${Math.round(hours * 60)} min` : `${hours} h`) : 'n/a'}</dd><dd className="hero-sm">{route.from} to {route.to}</dd></dl>
      <HeroDock from={route.from} to={route.to} onChange={onChange} onGo={onGo} />
    </section>
  )
}

const INTRO_KEY = 'raastashare:intro-seen'
function introSeen() {
  try { return sessionStorage.getItem(INTRO_KEY) === '1' } catch { return false }
}

export default function Home({ state, profile, setProfile }) {
  // The trust facts and routes come from here, so the break-ui toggle (dev
  // only) can swap in worst-case data at this one point.
  const dataMode = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('data') : null
  const fixture = (import.meta.env.DEV && HOME_FIXTURES[dataMode]) || {}
  const trust = fixture.trust ?? TRUST
  const baseRoutes = fixture.routes ?? ROUTES
  // Idea 40: where "Routes we cover" starts from. Worst-case data (dev only)
  // keeps its own list and hides the choice.
  const [origin, setOrigin] = useState(HUB)
  const routes = fixture.routes ?? (origin === HUB ? ROUTES : routesFrom(origin))

  const [skipIntro] = useState(introSeen)
  // Motion demo 8: the whole page fades in on the first visit.
  const fade = usePageFade(!skipIntro)
  // The route chosen in the hero. The map, the fare and the "Find a carrier"
  // link all read these two, so they always show the same cities.
  // A change replaces both at once, so the last change always wins.
  // `picked` turns true once the person uses the finder or the map, which
  // stops the rotating city (idea 38).
  const [route, setRoute] = useState({ from: HUB, to: 'Lahore', changed: false, picked: false })
  const chooseRoute = (from, to) => setRoute({ from, to, changed: true, picked: true })
  const hero = useRef(null)
  const reduced = useReducedMotion()
  // On the first visit the first change waits for the intro to finish.
  useEffect(() => {
    try { sessionStorage.setItem(INTRO_KEY, '1') } catch { /* storage blocked */ }
  }, [])

  // Choosing a side also signs you in as a demo person with that role
  // (unless you already have it).
  const become = (role) => () => {
    // Real accounts (shared backend) keep their role; the page then explains.
    if (setProfile && profile.role !== role) setProfile(firstWithRole(role))
  }

  return (
    <div className={`space-y-16 sm:space-y-24 ${skipIntro || route.changed ? 'intro-done' : ''} ${fade}`}>
      {/* Hero: premium (giant name, phone over it, corner facts, glass dock) */}
      <div>
      <HeroPremium route={route} onChange={chooseRoute} onGo={become('sender')} />
      <p className="mt-5 text-center text-muted">
        Travelling anyway?{' '}
        <a href="#/carrier" data-testid="choose-carrier" onClick={become('carrier')}
          className="font-bold text-brand-ink underline underline-offset-4">Post a journey</a>
      </p>
      <TrustStrip items={trust} />
      {baseRoutes.length > 0 && <div className="mt-8"><RouteTicker items={tickerItems(baseRoutes)} /></div>}
      </div>

      {/* How it works: numbered steps, each beside the real screen */}
      <section>
        <h2 className="text-4xl font-bold sm:text-6xl">How it works</h2>
        <p className="mt-2 max-w-2xl text-lg text-muted">
          Three steps, where we estimate phone calls and bargaining take about eight. A match takes under a minute.
        </p>
        <Walkthrough />
      </section>

      {/* Routes we cover: one list, no cards. Each route opens the Send page,
          with that route chosen.
          With no routes the section is left out (an empty list says nothing);
          the counts in the line under the heading come from the data. */}
      {routes.length > 0 && (
        <section>
          {/* Motion demos 2 and 1: code tags drop beside the heading, and a
              road draws itself under it as you scroll */}
          <h2 className="text-4xl font-bold sm:text-6xl">
            Routes we cover<CountBox count={routes.length} what="routes" /> <CodeStickers codes={routes.slice(0, 4).map((r) => r.toCode || r.to)} />
          </h2>
          <p className="mt-2 max-w-2xl text-lg text-muted">
            From {routes[0].from} to {routes.length === 1 ? 'one other city' : `the ${inWords(routes.length)} other cities`}.
            {' '}Any two of the {inWords(CITIES.length)} work the same way.
          </p>
          {!fixture.routes && <LeavingFrom value={origin} onChange={setOrigin} />}
          <ScrollRoad fromCode={routes[0].fromCode || routes[0].from} toCode={routes[routes.length - 1].toCode || routes[routes.length - 1].to} />
          <RouteList routes={routes} onChoose={become('sender')} />
        </section>
      )}

      {/* A real photo: the trips already happen, with room to spare */}
      <PhotoBand />

      {/* Price comparison from the proposal, on a label-black band */}
      <CostBand />

      {/* Where your money goes (idea 23) */}
      <MoneyFlow />

      {/* What can never be sent (idea 14) */}
      <CantGo />

      {/* Questions people ask before trusting a stranger with a parcel.
          Desktop: heading and button on the left, questions on the right (idea 12). */}
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <h2 className="text-4xl font-bold sm:text-6xl">FAQ&rsquo;s<CountBox count={QUESTIONS.length} what="questions" /></h2>
          <button type="button" className="btn btn-primary mt-5"
            onClick={() => document.getElementById('cant-go')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}>
            Check what you can send
          </button>
        </div>
        <Questions />
      </section>

      {/* Closing: the same two choices again, as a two-colour split: label
          black for senders, kraft for carriers. One line and one button each; the
          halves share rows so both buttons line up. */}
      <section className="grid overflow-hidden rounded-surface sm:grid-cols-2" data-testid="closing-split">
        <div className="flex flex-col items-start gap-7 sm:row-span-3 sm:grid sm:grid-rows-subgrid sm:justify-items-start bg-brand px-5 py-10 text-white sm:px-10 sm:py-14">
          <h2 className="text-3xl font-bold sm:text-4xl">Sending something? Put it on a trip that is already going.</h2>
          <a href="#/sender" className="btn btn-secondary" onClick={become('sender')}>Post a parcel</a>
        </div>
        <div className="flex flex-col items-start gap-7 sm:row-span-3 sm:grid sm:grid-rows-subgrid sm:justify-items-start bg-sunk px-5 py-10 text-ink sm:px-10 sm:py-14">
          <h2 className="text-3xl font-bold sm:text-4xl">Travelling anyway? Earn from the space you have.</h2>
          <a href="#/carrier" className="btn btn-primary" onClick={become('carrier')}>Post a journey</a>
          <Carriers journeys={state?.journeys ?? []} />
        </div>
      </section>
      <PinnedFinder from={route.from} to={route.to} onGo={become('sender')} />
      {import.meta.env.DEV && <DataToggle current={dataMode} />}
    </div>
  )
}
