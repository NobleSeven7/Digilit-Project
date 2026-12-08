// A simple map of the eight cities, used on the Send page. The route the
// sender picks (From -> To) is drawn in green, so it works for every pair
// of cities. Positions are approximate and the lines are straight: this is
// a picture of the route, not a maps service.
import { tripHours } from '../data/constants.js'

// Where each city sits in the drawing (x, y) and which side its name goes.
// Based on the cities' real positions; Rawalpindi is nudged away from
// Islamabad so the two do not overlap.
const PLACES = {
  Peshawar: { x: 196, y: 34, side: 'left' },
  Islamabad: { x: 246, y: 42, side: 'right' },
  Rawalpindi: { x: 226, y: 62, side: 'left' },
  Lahore: { x: 290, y: 116, side: 'right' },
  Faisalabad: { x: 244, y: 122, side: 'left' },
  Multan: { x: 192, y: 160, side: 'left' },
  Quetta: { x: 44, y: 158, side: 'right' },
  Karachi: { x: 46, y: 330, side: 'right' },
}

export default function CityMap({ origin, destination }) {
  const from = PLACES[origin]
  const to = PLACES[destination]
  const hasRoute = origin !== destination
  const hours = tripHours(origin, destination)

  // Road geometry: the arrowhead sits just short of the end city, so the
  // route's direction is shown by the arrow.
  let arrow = ''
  if (hasRoute) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const len = Math.hypot(dx, dy)
    const ux = dx / len
    const uy = dy / len
    const tipX = to.x - ux * 22
    const tipY = to.y - uy * 22
    const baseX = tipX - ux * 16
    const baseY = tipY - uy * 16
    arrow = `${tipX},${tipY} ${baseX - uy * 10},${baseY + ux * 10} ${baseX + uy * 10},${baseY - ux * 10}`
  }

  return (
    <figure className="flex h-full flex-col justify-center rounded-control bg-sunk p-3" data-testid="city-map"
      data-route={hasRoute ? `${origin}-${destination}` : ''}>
      <svg viewBox="0 0 385 360" className="mx-auto block w-full max-w-sm" role="img"
        aria-label={hasRoute
          ? `Map showing the route from ${origin} to ${destination}, about ${hours} hours by road`
          : 'Map of the eight cities'}>
        {/* The chosen route: a green road with an arrow towards the end */}
        {hasRoute && (
          <>
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              stroke="var(--color-brand-ink)" strokeWidth="8" strokeLinecap="round" />
            <polygon points={arrow} fill="var(--color-brand-ink)" stroke="var(--color-brand-ink)"
              strokeWidth="2" strokeLinejoin="round" />
          </>
        )}

        {/* Every city: faint unless it is an end of the route. Start = open ring, end = solid pin. */}
        {Object.entries(PLACES).map(([name, place]) => {
          const isStart = hasRoute && name === origin
          const isEnd = hasRoute && name === destination
          const chosen = isStart || isEnd
          const gap = chosen ? 18 : 12
          return (
            <g key={name}>
              <circle cx={place.x} cy={place.y} r={chosen ? 10 : 5}
                fill={isEnd ? 'var(--color-brand-ink)' : 'var(--color-surface)'}
                stroke={chosen ? 'var(--color-brand-ink)' : 'var(--color-muted)'}
                strokeWidth={chosen ? 4 : 2} opacity={chosen ? 1 : 0.7} />
              {/* The outline keeps a name readable where the road passes behind it */}
              <text x={place.side === 'left' ? place.x - gap : place.x + gap} y={place.y + 5}
                textAnchor={place.side === 'left' ? 'end' : 'start'}
                fontSize={chosen ? 22 : 16} fontWeight={chosen ? 700 : 400}
                fill={chosen ? 'var(--color-ink)' : 'var(--color-muted)'}
                opacity={chosen ? 1 : 0.8}
                stroke="var(--color-sunk)" strokeWidth="5" paintOrder="stroke">
                {name}
              </text>
            </g>
          )
        })}
      </svg>
      {hasRoute && (
        <p className="mt-1 text-center font-display text-2xl font-bold text-ink" aria-hidden="true">
          {hours} h
        </p>
      )}
      <figcaption className="text-center text-sm text-muted">
        {hasRoute
          ? `From ${origin} to ${destination}, about ${hours} hours by road. Map not to scale.`
          : 'Choose two different cities to see the route.'}
      </figcaption>
    </figure>
  )
}

// Phones: the same route as a small horizontal ticket, shown right under the
// From and To fields. Start is an open ring, end is a solid dot, the arrow
// points at the end, and the trip time sits in the middle.
export function RouteTicket({ origin, destination }) {
  const hasRoute = origin !== destination
  const hours = tripHours(origin, destination)
  if (!hasRoute) {
    return (
      <p className="rounded-control bg-sunk p-3 text-center text-sm text-muted" data-testid="route-ticket">
        Choose two different cities to see the route.
      </p>
    )
  }
  return (
    <div className="rounded-control bg-sunk px-3 py-3" data-testid="route-ticket"
      data-route={`${origin}-${destination}`}
      role="img" aria-label={`Route from ${origin} to ${destination}, about ${hours} hours by road`}>
      <div className="flex items-center gap-2 text-sm font-bold text-ink">
        <span className="min-w-0 flex-1 truncate">{origin}</span>
        <span className="min-w-0 flex-1 truncate text-right">{destination}</span>
      </div>
      <svg viewBox="0 0 300 24" className="mt-1 block h-6 w-full" aria-hidden="true" preserveAspectRatio="none">
        <circle cx="10" cy="12" r="7" fill="var(--color-surface)" stroke="var(--color-brand-ink)" strokeWidth="3.5" />
        <line x1="17" y1="12" x2="268" y2="12" stroke="var(--color-brand-ink)" strokeWidth="5" strokeLinecap="round" />
        <polygon points="278,12 262,4 262,20" fill="var(--color-brand-ink)" />
        <circle cx="290" cy="12" r="8" fill="var(--color-brand-ink)" stroke="var(--color-brand-ink)" strokeWidth="2" />
      </svg>
      <p className="mt-1 text-center text-sm text-muted">
        <span className="font-display text-xl font-bold text-ink">{hours} h</span> by road. Map not to scale.
      </p>
    </div>
  )
}
