// The Home page's main picture: the eight cities drawn as a route map. The
// route chosen in the hero's route finder (from, to) is drawn as a heavy
// road with its two end cities labelled; the rest of the network stays quiet
// (thin, light lines and smaller names). A parcel rides the chosen road once
// when the page first opens.
//
// It is a diagram, not a real map: the cities are in roughly the right
// places, and the lines are straightened like a metro map. It is printed
// like a road atlas on a shipping label: the lines are drawn as small roads
// with signs for the main highways, a thin frame with corner marks goes
// round it (with a north arrow and "Diagram, not to scale"), and the two
// chosen cities get a black code tag (ISB, LHE) in the codes' typewriter font.
import { useState } from 'react'
import { codeOf } from './RouteCodes.jsx'
import { tripHours } from '../data/constants.js'
import { roadTime, nextTrips, nextTripLabel } from '../lib/format.js'

// The points on the map. Eight cities, plus one junction south of Lahore
// where the Faisalabad line joins the main line.
const POINTS = {
  Peshawar: [60, 80],
  Islamabad: [220, 80],
  Rawalpindi: [220, 150],
  Lahore: [440, 160],
  Faisalabad: [290, 290],
  Multan: [340, 340],
  Quetta: [70, 340],
  Karachi: [130, 440],
  junction: [440, 240],
}

// The lines between neighbouring points. "via" lists the bends in between,
// so every stretch is straight or at 45 degrees.
const LINKS = [
  { a: 'Peshawar', b: 'Islamabad', via: [] },
  { a: 'Islamabad', b: 'Lahore', via: [[300, 160]] },
  { a: 'Islamabad', b: 'Rawalpindi', via: [] },
  { a: 'Rawalpindi', b: 'Faisalabad', via: [[220, 220]] },
  { a: 'Faisalabad', b: 'Multan', via: [] },
  { a: 'Faisalabad', b: 'junction', via: [[390, 290]] },
  { a: 'Lahore', b: 'junction', via: [] },
  { a: 'junction', b: 'Multan', via: [] },
  { a: 'Multan', b: 'Karachi', via: [[240, 440]] },
  { a: 'Quetta', b: 'Multan', via: [] },
  { a: 'Quetta', b: 'Karachi', via: [[70, 380]] },
]

// One link's points from "start" to the other end, bends included.
function linkPoints(link, start) {
  const points = [POINTS[link.a], ...link.via, POINTS[link.b]]
  return start === link.a ? points : points.reverse()
}
const length = (points) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0)
const toPath = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')

// The shortest way along the lines from one city to another (Dijkstra's
// method over nine points: small enough to work out on every change).
// Returns the road as an SVG path, or null for the same city twice.
export function roadBetween(from, to) {
  if (from === to || !POINTS[from] || !POINTS[to]) return null
  const best = { [from]: { cost: 0, points: [POINTS[from]] } }
  const done = new Set()
  for (;;) {
    const here = Object.keys(best).filter((p) => !done.has(p)).sort((a, b) => best[a].cost - best[b].cost)[0]
    if (!here) return null
    if (here === to) return toPath(best[here].points)
    done.add(here)
    for (const link of LINKS.filter((l) => l.a === here || l.b === here)) {
      const next = link.a === here ? link.b : link.a
      const step = linkPoints(link, here)
      const cost = best[here].cost + length(step)
      if (!best[next] || cost < best[next].cost) best[next] = { cost, points: [...best[here].points, ...step.slice(1)] }
    }
  }
}

// Idea 28: which way the bus rolls back before it drives. The road's first
// stretch gives the direction it will set off in; the wind-up is 7 units the
// other way (as --bx and --by for .bus-wind in src/index.css).
export function windUp(road) {
  const parts = road.match(/[MLHV]|-?\d+(?:\.\d+)?/g)
  const x0 = Number(parts[1]), y0 = Number(parts[2])
  const [cmd, a, b] = parts.slice(3, 6)
  const x1 = cmd === 'V' ? x0 : Number(a)
  const y1 = cmd === 'H' ? y0 : cmd === 'V' ? Number(a) : Number(b)
  const size = Math.hypot(x1 - x0, y1 - y0) || 1
  const round = (n) => `${Math.round(n * 10) / 10}px`
  return { '--bx': round(((x0 - x1) / size) * 7), '--by': round(((y0 - y1) / size) * 7) }
}

// Signs for the main highways, placed on their stretch of line: M-1
// Peshawar-Islamabad, M-2 Islamabad-Lahore, N-5 Lahore-Multan, M-4
// Faisalabad-Multan and N-25 Quetta-Karachi.
const SIGNS = [
  { name: 'M-1', x: 140, y: 80 }, { name: 'M-2', x: 372, y: 160 }, { name: 'N-5', x: 440, y: 214 },
  { name: 'M-4', x: 315, y: 315 }, { name: 'N-25', x: 96, y: 406 },
]

// The frame: a thin ink line with crop marks at the corners, inside the
// picture's edges so nothing is cut off on a phone.
const FRAME = { left: 22, top: 20, right: 554, bottom: 494 }
const CORNERS = [[FRAME.left, FRAME.top], [FRAME.right, FRAME.top], [FRAME.left, FRAME.bottom], [FRAME.right, FRAME.bottom]]

// A chosen city's code tag sits beside its name. SVG text cannot be
// measured before it is drawn, so the name's width is estimated from its
// length (28px condensed bold: about 13.6px a letter). A tag that would
// run past the frame moves under the name instead (Lahore).
const TAG_W = 46
function tagSpot({ name, label, tag }) {
  if (tag) return tag
  const w = name.length * 14.6
  let x = label.anchor === 'start' ? label.x + w + 8 : label.anchor === 'end' ? label.x - w - 8 - TAG_W : label.x + w / 2 + 8
  let y = label.y - 21
  if (x + TAG_W > FRAME.right - 14) { x = label.anchor === 'start' ? label.x : x; y = label.y + 10 }
  return { x, y }
}

// Where each city's name goes.
const CITIES = [
  // Peshawar's tag sits under its dot: beside the name it would hit Islamabad.
  // "chip" is where idea 45's next-trip chip goes, clear of the roads, the
  // names, the code tags and the signs. align 'end' means the chip ends at x;
  // asEnd is a second spot for when the city is a chosen end (its code tag
  // takes the first one), where "short" keeps the label short enough to fit.
  { name: 'Peshawar', label: { x: 44, y: 56, anchor: 'start' }, tag: { x: 37, y: 98 }, chip: { x: 30, y: 92, asEnd: { x: 88, y: 98, short: true } } },
  { name: 'Islamabad', label: { x: 232, y: 52, anchor: 'start' }, chip: { x: 244, y: 58 } },
  // Rawalpindi's tag sits under its name: to the left it would leave the frame.
  { name: 'Rawalpindi', label: { x: 200, y: 157, anchor: 'end' }, tag: { x: 154, y: 168 }, chip: { x: 208, y: 198, align: 'end' } },
  { name: 'Lahore', label: { x: 458, y: 166, anchor: 'start' }, chip: { x: 428, y: 116, align: 'end' } },
  // Faisalabad's tag sits right of its dot: left of the name it would hit Quetta.
  { name: 'Faisalabad', label: { x: 274, y: 297, anchor: 'end' }, tag: { x: 300, y: 258 }, chip: { x: 274, y: 308, align: 'end' } },
  { name: 'Multan', label: { x: 360, y: 346, anchor: 'start' }, chip: { x: 360, y: 358 } },
  { name: 'Quetta', label: { x: 54, y: 316, anchor: 'start' }, chip: { x: 84, y: 352 } },
  { name: 'Karachi', label: { x: 130, y: 476, anchor: 'middle' }, chip: { x: 244, y: 450 } },
]

// Idea 45 (from EventBeds' price chips): a small black chip by each city
// with an open trip, saying when the next carrier leaves it. The width is
// estimated from the text (13px Plex Mono: about 7.9px a letter) plus the
// small bus mark. Cities with no open trip get no chip.
const chipWidth = (text) => Math.round(32 + text.length * 7.9)

// changed: true once the person has picked
// a route themselves; the chosen road then redraws quickly (.route-change)
// instead of joining the once-per-visit intro.
// Idea 26: tapping or clicking a city that is not one of the two ends makes
// it the "To" city (onPick). With a mouse, pointing at it first shows a
// small tag with its code, name and road time from the "From" city. The
// route finder's dropdowns stay the keyboard way to choose.
const PICK_W = 232
function pickTag(city, from) {
  const time = roadTime(tripHours(from, city.name))
  const x = Math.min(Math.max(city.label.x - (city.label.anchor === 'end' ? PICK_W : city.label.anchor === 'middle' ? PICK_W / 2 : 0), FRAME.left + 6), FRAME.right - PICK_W - 6)
  const below = city.label.y + 12
  const y = below + 52 > FRAME.bottom - 6 ? city.label.y - 26 - 52 : below
  return { x, y, time }
}

export default function HeroMap({ from, to, changed, onPick, trips = [] }) {
  const [pointing, setPointing] = useState(null)
  const road = roadBetween(from, to)
  const ends = road ? [from, to] : []
  const next = nextTrips(trips)
  const chips = CITIES.filter((c) => next[c.name]).map((c) => {
    const spot = ends.includes(c.name) && c.chip.asEnd ? c.chip.asEnd : c.chip
    return { name: c.name, chip: spot, text: nextTripLabel(next[c.name], new Date(), spot.short) }
  })
  const said = chips.length ? ` Next trips: ${chips.map((c) => `${c.name} ${c.text}`).join(', ')}.` : ''
  return (
    <svg viewBox="12 10 552 494" className="block w-full xl:w-[calc(100%+4rem)] xl:max-w-none"
      role="img" data-testid="hero-map"
      data-route={road ? `${codeOf(from)}-${codeOf(to)}` : ''}
      aria-label={(road
        ? `Route map of eight cities, with ${from} to ${to} highlighted.`
        : 'Route map of eight cities.') + said}>
      {/* The frame, north arrow and scale note, like print on a label */}
      <g className="stop-enter" style={{ '--i': 0 }} aria-hidden="true">
        <rect x={FRAME.left} y={FRAME.top} width={FRAME.right - FRAME.left} height={FRAME.bottom - FRAME.top}
          fill="none" stroke="var(--color-ink)" strokeWidth="2" />
        {CORNERS.map(([x, y]) => (
          <g key={`${x}-${y}`} stroke="var(--color-ink)" strokeWidth="2">
            <line x1={x - 8} y1={y} x2={x + 8} y2={y} /><line x1={x} y1={y - 8} x2={x} y2={y + 8} />
          </g>
        ))}
        <g transform={`translate(${FRAME.right - 28} 64)`}>
          <path d="M0 -22 L9 8 L0 2 L-9 8 Z" fill="var(--color-ink)" />
          <text y="26" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700" fontSize="16" fill="var(--color-ink)">N</text>
        </g>
        <text x={FRAME.right - 10} y={FRAME.bottom - 10} textAnchor="end" fontFamily="var(--font-body)" fontSize="13"
          fill="var(--color-muted)">Diagram, not to scale</text>
      </g>

      {/* The whole network, quiet: each line a small road (a darker edge
          with a pale middle) */}
      {LINKS.map((link, index) => {
        const d = toPath(linkPoints(link, link.a))
        return (
          <g key={`${link.a}-${link.b}`}>
            <path d={d} pathLength="1" className="route-draw" style={{ '--i': index % 5 }} fill="none"
              stroke="var(--color-route-2)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} pathLength="1" className="route-draw" style={{ '--i': index % 5 }} fill="none"
              stroke="var(--color-surface)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )
      })}

      {/* The chosen route as a road with a dashed centre line. "key" makes a
          new route a new drawing, so a quick second change replaces the
          first one's animation instead of waiting for it. */}
      {road && (
        <g key={road} className={changed ? 'route-change' : ''} data-testid="map-road">
          <path d={road} pathLength="1" className={changed ? 'route-change-line' : 'route-draw'} style={{ '--i': 5 }}
            fill="none" stroke="var(--color-ink)" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
          <path d={road} className={changed ? '' : 'stop-enter'} style={{ '--i': 6 }}
            fill="none" stroke="var(--color-paper)" strokeWidth="2" strokeDasharray="7 7" opacity="0.8" />
        </g>
      )}

      {/* Idea 37 (from the "swarm" site): one small, quiet bus for each trip
          carriers have posted, driving its road on a loop. Drawn over the
          chosen road (most trips share it) but under the city names and the
          main bus. At most 8; spread out along the loop. Reduced motion parks
          them part way. */}
      {trips.length > 0 && (
        <g className="stop-enter" style={{ '--i': 9 }} aria-hidden="true" data-testid="map-trips">
          {trips.slice(0, 8).map((trip, index) => {
            const d = roadBetween(trip.origin, trip.destination)
            if (!d) return null
            return (
              <rect key={trip.id} className="map-trip" x="-11" y="-6" width="22" height="12" rx="2"
                fill="var(--color-surface)" stroke="var(--color-route-3)" strokeWidth="2.5"
                style={{ offsetPath: `path("${d}")`, '--d': `${-index * 2.3}s`, '--at': `${(index * 37) % 90 + 5}%` }} />
            )
          })}
        </g>
      )}

      {/* Highway signs */}
      {SIGNS.map(({ name, x, y }, index) => (
        <g key={name} className="stop-enter" style={{ '--i': 7 + (index % 3) }} aria-hidden="true">
          <rect x={x - 21} y={y - 11} width="42" height="22" rx="3" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="1.5" />
          <text x={x} y={y + 5} textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600" fontSize="14"
            fill="var(--color-ink)">{name}</text>
        </g>
      ))}

      {/* Stops and city names: the two ends large and dark, with code tags;
          the rest small and muted */}
      {CITIES.map((city, index) => {
        const [x, y] = POINTS[city.name]
        const end = ends.includes(city.name)
        return (
          <g key={city.name} className={`stop-enter${onPick && !end ? ' cursor-pointer' : ''}`} style={{ '--i': index }} data-end={end || undefined}
            onClick={onPick && !end ? () => { setPointing(null); onPick(city.name) } : undefined}
            onPointerEnter={onPick && !end ? (e) => e.pointerType === 'mouse' && setPointing(city.name) : undefined}
            onPointerLeave={onPick ? () => setPointing(null) : undefined}>
            <circle cx={x} cy={y} r={end ? 12 : 7} fill="var(--color-surface)"
              stroke={end ? 'var(--color-ink)' : 'var(--color-route-2)'} strokeWidth={end ? 5 : 3} />
            <text x={city.label.x} y={city.label.y} textAnchor={city.label.anchor}
              fontFamily="var(--font-display)" fontWeight={end ? 700 : 600} fontSize={end ? 28 : 20}
              fill={end ? 'var(--color-ink)' : 'var(--color-muted)'} stroke="var(--color-paper)" strokeWidth="5" paintOrder="stroke">
              {city.name}
            </text>
            {end && (() => {
              const { x: tx, y: ty } = tagSpot(city)
              return (
                <g>
                  <rect x={tx} y={ty} width={TAG_W} height="24" rx="3" fill="var(--color-ink)" />
                  <text x={tx + TAG_W / 2} y={ty + 17} textAnchor="middle" fontFamily="var(--font-mono)" fontWeight="600"
                    fontSize="14" fill="var(--color-surface)">{codeOf(city.name)}</text>
                </g>
              )
            })()}
            {/* A bigger, invisible spot to tap than the small stop itself (on top) */}
            {onPick && !end && <circle cx={x} cy={y} r="22" fill="transparent" data-testid={`map-city-${codeOf(city.name)}`} />}
          </g>
        )
      })}

      {/* Idea 45: when the next trip leaves each city */}
      {chips.length > 0 && (
        <g className="stop-enter" style={{ '--i': 8 }} aria-hidden="true" data-testid="map-next-trips">
          {chips.map(({ name, chip, text }) => {
            const w = chipWidth(text)
            const x = chip.align === 'end' ? chip.x - w : chip.x
            return (
              <g key={name} data-testid={`map-next-${codeOf(name)}`}>
                <rect x={x} y={chip.y} width={w} height="24" rx="3" fill="var(--color-ink)" />
                <rect x={x + 7} y={chip.y + 8} width="13" height="8" rx="1.5" fill="none" stroke="var(--color-surface)" strokeWidth="1.5" />
                <text x={x + 25} y={chip.y + 17} fontFamily="var(--font-mono)" fontWeight="600" fontSize="13"
                  fill="var(--color-surface)">{text}</text>
              </g>
            )
          })}
        </g>
      )}

      {/* Idea 26: the tag for the city under the mouse */}
      {pointing && !ends.includes(pointing) && (() => {
        const city = CITIES.find((c) => c.name === pointing)
        const { x, y, time } = pickTag(city, from)
        return (
          <g aria-hidden="true" pointerEvents="none" data-testid="map-pick-tag">
            <rect x={x} y={y} width={PICK_W} height="52" rx="3" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="2" />
            <text x={x + 12} y={y + 22} fontFamily="var(--font-mono)" fontWeight="600" fontSize="15" fill="var(--color-ink)">
              {codeOf(city.name)} · {city.name}
            </text>
            <text x={x + 12} y={y + 42} fontFamily="var(--font-body)" fontSize="13" fill="var(--color-muted)">
              {time ? `${time[0].toUpperCase()}${time.slice(1)} · ` : ''}tap to send here
            </text>
          </g>
        )
      })()}

      {/* The bus (motion demo 9): a small bus carrying the red parcel drives
          the road once in the intro, leaving puffs of dust, then rests at the
          destination. A new route sends it down the new road. */}
      {road && (
        <g key={`bus-${road}`} className={changed ? 'bus-change' : ''} aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <circle key={n} className="map-dust" r="6" fill="var(--color-route-3)"
              style={{ offsetPath: `path("${road}")`, '--n': n }} />
          ))}
          <g className="map-parcel" style={{ offsetPath: `path("${road}")` }}>
            <g className="bus-wind" style={windUp(road)}>
            <rect x="-20" y="-11" width="40" height="22" rx="3" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="3" />
            <rect x="-14" y="-6" width="9" height="7" fill="var(--color-ink)" />
            <rect x="-2" y="-6" width="9" height="7" fill="var(--color-ink)" />
            <rect x="9" y="-6" width="6" height="12" fill="var(--color-ink)" />
            <rect x="-9" y="-21" width="14" height="10" fill="var(--color-hold)" stroke="var(--color-surface)" strokeWidth="2" />
            </g>
          </g>
        </g>
      )}
    </svg>
  )
}
