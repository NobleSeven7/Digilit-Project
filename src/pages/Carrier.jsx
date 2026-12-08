// Carrier page: post a journey with spare capacity, and see which parcels
// fit a journey (the carrier's side of matching).
import { useEffect, useRef, useState } from 'react'
import { useExit } from '../lib/motion.js'
import { CITIES, VEHICLES, VEHICLE_TYPES, STATUS, DELIVERY, PERISHABLE_MAX_TRIP_HOURS } from '../data/constants.js'
import { findMatches, evaluateCarrier, isAvailable, withSpaceLeft } from '../lib/matching.js'
import { calculatePrice } from '../lib/pricing.js'
import { startDelivery } from '../lib/delivery.js'
import { goTo } from '../lib/navigation.js'
import { sendToWebhook } from '../lib/webhook.js'
import { dayAt, makeId, pkTime, formatDateTime, formatDay, formatPKR, vehicleLabel, vehicleSubject } from '../lib/format.js'
import { ChevronDownIcon } from '../components/Icons.jsx'
import PageHeader from '../components/PageHeader.jsx'
import RoleNotice from '../components/RoleNotice.jsx'
import RouteLine from '../components/RouteLine.jsx'
import RuleCheck from '../components/RuleCheck.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import SuccessTick from '../components/SuccessTick.jsx'
import RouteJoin from '../components/RouteJoin.jsx'
import posthog, { posthogEnabled } from '../lib/posthog.js'
import { waitingParcelsFrom } from '../lib/summaries.js'
import { capacityUnavailable, waitingUnavailable } from '../lib/availability.js'
import Unavailable from '../components/Unavailable.jsx'


// Largest spare capacity accepted for a car or van (kg).
const MAX_SPARE_KG = 500

// What each field is called in the message beside "Post journey", so the
// message names the field instead of pointing at a colour (as on Send).
const FIELD_NAMES = { route: 'From and To', departure: 'the departure time', spare: 'the spare capacity' }

// The message under a field that needs fixing (nothing when it is fine).
// Same look and behaviour as the Send page.
function FieldError({ error, field }) {
  const [shown, leaving] = useExit(error?.field === field ? error : null)
  if (!shown) return null
  if (leaving) return <p aria-hidden="true" className="leave-fade mt-1 font-bold text-fail">{shown.text}</p>
  return <p id={`${field}-error`} className="fade-in-quick mt-1 font-bold text-fail">{shown.text}</p>
}

// The carrier's side of matching. For one journey it shows:
//   1. requests senders have already sent to this carrier
//   2. parcels that pass all four rules (the carrier can offer to carry one)
//   3. parcels that do not fit, with the rule that failed
// It uses the same four rules as the sender's Matches page.
// The signed-in carrier's journeys that are open and have not left yet, newest
// first. spareKg here is the space still free after parcels already booked.
function openJourneys(state, carrierName) {
  return withSpaceLeft(state)
    .filter((j) => isAvailable(j) && j.carrierName === carrierName)
    .reverse()
}

// For one journey: requests waiting for the carrier's answer, parcels that
// fit, and parcels that do not (with the rules checked).
function parcelsFor(state, journey, profile) {
  // Requests a sender has sent for this journey that still need an answer.
  // Only requests this carrier has not answered yet. The carrier's own offers
  // are waiting for the sender, so they are not listed here.
  const requests = state.deliveries.filter(
    (d) => d.journeyId === journey.id && d.status === DELIVERY.AWAITING_ACCEPT
      && !d.carrierAccepted)

  // Check every parcel that is still looking for a carrier against this journey.
  // A parcel the item check marked "possibly prohibited" stays hidden until an
  // admin has allowed it.
  // Only what the four rules and the fee need: no sender name until that
  // sender sends a request. With real accounts the database lists them
  // (state.summaries.waiting); the demo works the same list out here. If that
  // call failed the page shows "unavailable" and never reaches this list.
  const waiting = state.summaries ? (state.summaries.waiting ?? []) : waitingParcelsFrom(state, profile)
  const results = waiting.map((shipment) => ({ shipment, ...evaluateCarrier(shipment, journey) }))
  const declined = (r) => r.shipment.rejectedJourneyIds.includes(journey.id)
  const fits = results.filter((r) => r.eligible && !declined(r))
    .sort((a, b) => b.shipment.weightKg - a.shipment.weightKg) // biggest fee first
  const others = results.filter((r) => !r.eligible || declined(r))
  return { requests, fits, others, declined }
}

// Why a parcel is not for this journey: the first failed rule, and the rest
// behind "See N more reasons" (it opens smoothly, like "See details" on Matches).
function FailedRules({ rules }) {
  if (rules.length === 0) return null
  const [first, ...rest] = rules
  return (
    <>
      <ul className="mt-3 grid gap-2">
        <RuleCheck rule={first} />
      </ul>
      {rest.length > 0 && (
        <details className="rule-details group mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-control font-bold text-brand-ink active:opacity-70
                              [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">See {rest.length} more {rest.length === 1 ? 'reason' : 'reasons'}</span>
            <span className="hidden group-open:inline">Hide {rest.length === 1 ? 'the other reason' : 'other reasons'}</span>
            <ChevronDownIcon size={18} className="transition-transform duration-(--dur-base) ease-[var(--ease-out)] group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="mt-2 grid gap-2">
            {rest.map((rule) => <RuleCheck key={rule.key} rule={rule} />)}
          </ul>
        </details>
      )}
    </>
  )
}

// Under the page title: a carrier who already has a journey sees at once
// what is waiting for it, with a jump to the list (which sits below the form).
function JourneySummary({ state, profile, carrierName, journeyId, onJump }) {
  if (capacityUnavailable(state) || waitingUnavailable(state)) return null
  const journeys = openJourneys(state, carrierName)
  const journey = journeys.find((j) => j.id === journeyId) || journeys[0]
  if (!journey) return null
  const { requests, fits } = parcelsFor(state, journey, profile)
  const parts = []
  if (requests.length > 0) parts.push(`${requests.length} ${requests.length === 1 ? 'request is' : 'requests are'} waiting for your answer`)
  parts.push(`${fits.length} ${fits.length === 1 ? 'parcel fits' : 'parcels fit'}`)
  return (
    <div className="card mb-6 flex max-w-2xl flex-wrap items-center justify-between gap-3" data-testid="journey-summary">
      <p>
        Your {journey.origin} to {journey.destination} trip, {formatDateTime(journey.departure)}:{' '}
        <strong>{parts.join(', ')}</strong>.
      </p>
      <button type="button" className={`btn ${requests.length > 0 ? 'btn-primary' : 'btn-secondary'}`}
        data-testid="jump-to-parcels" onClick={onJump}>
        See parcels
      </button>
    </div>
  )
}

function JourneyParcels({ state, save, profile, carrierName, journeyId, onPick, reload }) {
  const journeys = openJourneys(state, carrierName)
  // Show the picked journey if it is one of them, else the newest.
  const journey = journeys.find((j) => j.id === journeyId) || journeys[0]

  if (!journey) {
    return (
      <section className="mt-10" data-testid="journey-parcels">
        <h2 className="text-2xl font-bold">Parcels for your journey</h2>
        <p className="card mt-3 text-muted" data-testid="no-journeys">
          {carrierName} has no open journeys. Post one above to see the parcels that fit it.
        </p>
      </section>
    )
  }

  // Which parcels fit depends on the space booked on trips and on the list of
  // waiting parcels, both from the database. If either call failed, offer nothing
  // that depends on them until it works again.
  if (capacityUnavailable(state) || waitingUnavailable(state)) {
    return (
      <section className="mt-10" data-testid="journey-parcels">
        <h2 className="text-2xl font-bold">Parcels for your journey</h2>
        <div className="mt-3 max-w-2xl">
          <Unavailable what={capacityUnavailable(state) ? 'Space left on trips' : 'The list of waiting parcels'}
            onRetry={reload} testId={capacityUnavailable(state) ? 'capacity-unavailable' : 'waiting-unavailable'} />
        </div>
      </section>
    )
  }

  const { requests, fits, others, declined } = parcelsFor(state, journey, profile)

  // The carrier offers to carry a parcel. The sender still has to accept.
  function handleOffer(shipment) {
    if (capacityUnavailable(state)) return
    const { newState, delivery } = startDelivery(state, shipment, journey, 'carrier')
    save(newState)
    if (posthogEnabled) {
      posthog.capture('delivery_request_created', {
        shipment_ref: shipment.id,
        initiated_by: 'carrier',
        item_type: shipment.itemType,
        weight_kg: shipment.weightKg,
        vehicle_type: journey.vehicleType,
      })
    }
    goTo(`delivery/${delivery.id}`)
  }

  const describe = (s) => `${s.weightKg} kg ${s.itemType.toLowerCase()}`

  return (
    <section className="mt-10" data-testid="journey-parcels">
      <h2 className="text-2xl font-bold">Parcels for your journey</h2>
      <p className="mt-1 max-w-2xl text-muted">
        Showing <strong>{carrierName}</strong>'s journeys. Every waiting parcel is checked
        against the journey with the same four rules senders see.
      </p>

      {/* Pick which journey to look at */}
      <div className="mt-4 max-w-xl">
        <label className="label" htmlFor="journeyPicker">Journey</label>
        <select id="journeyPicker" className="field" value={journey.id} onChange={(e) => onPick(e.target.value)}>
          {journeys.map((j) => (
            <option key={j.id} value={j.id}>
              {j.origin} to {j.destination}, {formatDay(j.departure)}
            </option>
          ))}
        </select>
        {/* The rest of the journey under the picker, where it is never cut off */}
        <p className="hint" data-testid="journey-details">
          Departs {formatDateTime(journey.departure)}. {vehicleLabel(journey.vehicleType)}, {journey.spareKg} kg spare{journey.postedSpareKg !== undefined ? ' left' : ''}.
        </p>
      </div>

      {/* 1. Requests already sent to this carrier */}
      {requests.length > 0 && (
        <div className="mt-6" data-testid="journey-requests">
          <h3 className="text-xl font-bold">{requests.length} waiting for your answer</h3>
          <ul className="mt-3 space-y-3">
            {requests.map((d) => {
              const s = state.shipments.find((x) => x.id === d.shipmentId)
              return (
                <li key={d.id} className="card flex flex-wrap items-center justify-between gap-3 border-hold bg-hold-tint">
                  <p>
                    <strong>{s.senderName}</strong> asked you to carry {s.weightKg} kg {s.itemType.toLowerCase()}.
                    You earn <strong>{formatPKR(d.price)}</strong>.
                  </p>
                  <a href={`#/delivery/${d.id}`} className="btn btn-primary">Open request</a>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* 2. Parcels that fit */}
      <div className="mt-6">
        <h3 className="text-xl font-bold" data-testid="fits-heading">
          {fits.length} {fits.length === 1 ? 'parcel fits' : 'parcels fit'} this journey
        </h3>
        {fits.length === 0 ? (
          <p className="card mt-3 text-muted">
            No waiting parcel passes all four rules for this journey yet. New parcels on your
            route will appear here.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {fits.map(({ shipment }) => (
              <li key={shipment.id} className="card" data-testid="parcel-card" data-fits="true">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold">{describe(shipment)}</p>
                    <p className="text-sm text-muted">
                      Needed by {formatDateTime(shipment.deadline)}. Uses{' '}
                      {Math.round((shipment.weightKg / journey.spareKg) * 100)}% of your spare space.
                    </p>
                  </div>
                  <p className="font-display text-3xl font-bold text-brand-ink">
                    {formatPKR(calculatePrice(shipment.weightKg, shipment.origin, shipment.destination))}
                  </p>
                </div>
                <button type="button" className="btn btn-primary mt-4 w-full sm:w-auto"
                  data-testid="offer-to-carry" onClick={() => handleOffer(shipment)}>
                  Offer to carry
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3. Parcels that do not fit, and why */}
      {others.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xl font-bold">{others.length} not for this journey, and why</h3>
          <ul className="mt-3 space-y-3">
            {others.map((r) => (
              <li key={r.shipment.id} className="card" data-testid="parcel-card" data-fits="false">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{describe(r.shipment)}</p>
                    <p className="text-sm text-muted">{r.shipment.origin} to {r.shipment.destination}</p>
                  </div>
                  <StatusBadge status={declined(r) ? DELIVERY.DECLINED : 'Not eligible'} />
                </div>
                {/* The first rule that failed is enough to say why; any others
                    open on request, so one parcel never fills a phone screen. */}
                <FailedRules rules={r.rules.filter((rule) => !rule.pass)} />

              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export default function Carrier({ state, save, profile, setProfile, reload }) {
  const carrierName = profile.name // the signed-in demo carrier
  const [origin, setOrigin] = useState('Islamabad')
  const [destination, setDestination] = useState('Lahore')
  const [departure, setDeparture] = useState(dayAt(1, 8)) // default: tomorrow 8 am
  const [vehicleType, setVehicleType] = useState('Car')
  const [spareKg, setSpareKg] = useState('10')
  // The problem to fix: { field, text }. "field" is 'route', 'departure',
  // 'spare' or 'form' (not about one field, e.g. already posted).
  const [error, setError] = useState(null)
  // Props for a field: marks it as wrong and links it to its message.
  const errorProps = (field) => (error?.field === field
    ? { 'aria-invalid': true, 'aria-describedby': `${field}-error` } : {})
  const [posted, setPosted] = useState(null) // the journey just posted, for the confirmation
  const [journeyId, setJourneyId] = useState(null) // which journey the parcel list is showing
  const parcelList = useRef(null) // points at the "Parcels for your journey" section
  const confirmation = useRef(null) // points at the "Journey posted" box

  // After posting, scroll the confirmation into view. On a phone it would
  // otherwise sit above the screen, and people tap "Post journey" again.
  useEffect(() => {
    if (posted && confirmation.current) {
      confirmation.current.scrollIntoView({ block: 'start' })
    }
  }, [posted])

  const vehicle = VEHICLES[vehicleType]
  const spare = Number(spareKg)

  function handleSubmit(event) {
    event.preventDefault()

    // A problem: show it under its field and move the cursor there, so the
    // person (and a screen reader) lands right on what needs fixing.
    const fail = (field, text) => {
      setError({ field, text })
      if (field !== 'form') document.getElementById(field === 'route' ? 'destination' : field === 'spare' ? 'spareKg' : field)?.focus()
    }
    if (origin === destination) return fail('route', 'Choose two different cities.')
    if (!(spare >= 0.5)) return fail('spare', 'Enter your spare capacity in kg (at least 0.5).')
    // Motorbike and bus have fixed limits; for a car or van we stop at 500 kg,
    // the same top value the capacity box allows, so typos are caught.
    const limit = vehicle.maxKg ?? MAX_SPARE_KG
    if (spare > limit) return fail('spare', `${vehicleSubject(vehicleType)} can take up to ${limit} kg.`)
    if (pkTime(departure) <= Date.now()) return fail('departure', 'That time has already passed. Choose a later departure time.')

    // Stop the same journey being posted twice (e.g. tapping the button again).
    const alreadyPosted = state.journeys.some((j) =>
      j.status === 'Open' && j.carrierName === carrierName && j.origin === origin &&
      j.destination === destination && j.departure === departure &&
      j.vehicleType === vehicleType && j.spareKg === spare)
    if (alreadyPosted) {
      return fail('form', 'This journey is already posted. Change a detail to post a different one.')
    }
    setError(null)

    const journey = {
      id: makeId('j'),
      carrierName, origin, destination, departure, vehicleType,
      spareKg: spare,
      status: 'Open',
    }
    const journeys = [...state.journeys, journey]

    // Retry: a new journey may solve requests that were unmatched until now.
    let helped = 0
    const shipments = state.shipments.map((shipment) => {
      const waiting = shipment.status === STATUS.RETRYING || shipment.status === STATUS.FLAGGED
      if (!waiting) return shipment
      const { eligible } = findMatches(shipment, withSpaceLeft({ ...state, journeys }))
      const stillOpen = eligible.filter((r) => !shipment.rejectedJourneyIds.includes(r.journey.id))
      if (stillOpen.length === 0) return shipment
      helped += 1
      return { ...shipment, status: STATUS.FOUND }
    })

    save({ ...state, journeys, shipments })
    if (posthogEnabled) {
      posthog.capture('journey_posted', {
        origin_city: origin,
        destination_city: destination,
        vehicle_type: vehicleType,
        spare_capacity_kg: spare,
        shipments_reactivated: helped,
      })
    }
    sendToWebhook('journey', {
      journeyId: journey.id, carrierName, origin, destination, departure, vehicleType, spareKg: spare,
    }, `Journey posted: ${origin} to ${destination}, ${spare} kg spare`)

    setPosted({ journey, helped })
    setJourneyId(journey.id) // show the parcels for the journey just posted
  }

  // A sender cannot post a journey: offer to switch to a carrier profile.
  if (profile.role !== 'carrier') {
    return (
      <div>
        <PageHeader title="Post a journey" />
        <RoleNotice profile={profile} setProfile={setProfile} needs="carrier" action="post a journey" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader title="Post a journey">
        Already driving between cities? Share your spare space and earn the delivery fee.
      </PageHeader>

      {/* Already has a journey: what is waiting for it, before the form */}
      {!posted && (
        <JourneySummary state={state} profile={profile} carrierName={carrierName} journeyId={journeyId}
          onJump={() => parcelList.current.scrollIntoView({ block: 'start' })} />
      )}

      {/* Confirmation shown after posting */}
      {posted && (
        <div ref={confirmation} role="status" data-testid="journey-posted"
          className="card mb-6 scroll-mt-4 border-brand-ink bg-brand-tint">
          <h2 className="flex items-center gap-3 text-xl font-bold text-brand-ink">
            <SuccessTick key={posted.journey.id} animate />
            Journey posted
          </h2>
          <div className="mt-3 max-w-md">
            <RouteLine origin={posted.journey.origin} destination={posted.journey.destination} />
          </div>
          <p className="mt-3">
            Departing {formatDateTime(posted.journey.departure)} with {posted.journey.spareKg} kg spare.{' '}
            {posted.helped > 0
              ? `Good news: ${posted.helped} waiting ${posted.helped === 1 ? 'request now has' : 'requests now have'} a carrier.`
              : 'Senders on this route will now see you in their results.'}
          </p>
          <button type="button" className="btn btn-primary mt-4" data-testid="see-parcels"
            onClick={() => parcelList.current.scrollIntoView({ block: 'start' })}>
            See parcels for this journey
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="card max-w-2xl space-y-4">
        <p data-testid="posting-as">
          Posting as <strong>{carrierName}</strong>
        </p>

        {/* From and To joined by a route line: down the side on phones,
            across between them on wider screens */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
          <RouteJoin vertical className="row-span-2 sm:hidden" />
          <div>
            <label className="label" htmlFor="origin">From</label>
            <select id="origin" className="field" value={origin} {...errorProps('route')}
              onChange={(e) => { setOrigin(e.target.value); if (error?.field === 'route') setError(null) }}>
              {CITIES.map((city) => <option key={city}>{city}</option>)}
            </select>
          </div>
          <span className="hidden sm:block"><RouteJoin /></span>
          <div>
            <label className="label" htmlFor="destination">To</label>
            <select id="destination" className="field" value={destination} {...errorProps('route')}
              onChange={(e) => { setDestination(e.target.value); if (error?.field === 'route') setError(null) }}>
              {CITIES.map((city) => <option key={city}>{city}</option>)}
            </select>
            <FieldError error={error} field="route" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="departure">Departure date and time</label>
          <input id="departure" className="field" type="datetime-local" value={departure} {...errorProps('departure')}
            onChange={(e) => { setDeparture(e.target.value); if (error?.field === 'departure') setError(null) }} />
          <FieldError error={error} field="departure" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="vehicleType">Vehicle type</label>
            <select id="vehicleType" className="field" value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}>
              {VEHICLE_TYPES.map((type) => <option key={type} value={type}>{vehicleLabel(type)}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="spareKg">Spare capacity (kg)</label>
            <input id="spareKg" className="field" type="number" inputMode="decimal"
              min="0.5" max={vehicle.maxKg ?? MAX_SPARE_KG} step="0.5" value={spareKg} {...errorProps('spare')}
              onChange={(e) => { setSpareKg(e.target.value); if (error?.field === 'spare') setError(null) }} />
            <FieldError error={error} field="spare" />
          </div>
        </div>

        {/* What this vehicle may carry, straight from the compatibility table */}
        <p className="rounded-control bg-brand-tint px-3 py-2 text-sm">
<strong>{vehicleSubject(vehicleType)}</strong> can carry: {vehicle.allowed.join(', ').toLowerCase()}
          {vehicleType === 'Car' ? ` (perishables only on trips under ${PERISHABLE_MAX_TRIP_HOURS} hours)` : ''}.{' '}
          {vehicle.maxKg !== null ? `Weight limit ${vehicle.maxKg} kg.` : 'Weight limit as you declare.'}
        </p>

        {/* Beside the button: what to fix, naming the field (or the whole
            message when it is not about one field). Read out at once. */}
        {error && (
          <p role="alert" className="rounded-control bg-fail-tint px-3 py-2 font-bold text-fail">
            {error.field === 'form' ? error.text : `Check ${FIELD_NAMES[error.field]}.`}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full sm:w-auto" data-testid="post-journey">
          Post journey
        </button>
      </form>

      {/* The carrier's side of matching: parcels for one of the open journeys */}
      <div ref={parcelList} className="scroll-mt-4">
        <JourneyParcels state={state} save={save} profile={profile} carrierName={carrierName}
          journeyId={journeyId} onPick={setJourneyId} reload={reload} />
      </div>
    </div>
  )
}
