// Delivery page: both sides accept -> pickup code -> delivery code -> escrow release.
// The payment is simulated: it is only a status tracked inside this app.
import { useRef, useState } from 'react'
import { STATUS, DELIVERY, ESCROW, MAX_CODE_TRIES } from '../data/constants.js'
import { generateOtp, generateDifferentOtp } from '../lib/otp.js'
import { sendToWebhook, noteInSyncLog } from '../lib/webhook.js'
import { goTo } from '../lib/navigation.js'
import { formatPKR, formatDateTime, formatShort, pickerLabels, isolate, buttonName, travelBy } from '../lib/format.js'
import { codeOf } from '../components/RouteCodes.jsx'
import { anotherCarrierFits, isAvailable, withSpaceLeft } from '../lib/matching.js'
import { calculateSaving, courierFee } from '../lib/pricing.js'
import { shake, useExit } from '../lib/motion.js'
import PageHeader from '../components/PageHeader.jsx'
import RouteLine from '../components/RouteLine.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import SuccessTick from '../components/SuccessTick.jsx'
import posthog, { posthogEnabled } from '../lib/posthog.js'
import { serverEnabled, enterCode, cancelDelivery, uploadPhoto } from '../lib/server.js'
import { makeId } from '../lib/format.js'
import { ratingBy } from '../lib/ratings.js'
import { shrinkToBlob, shrinkToDataUrl } from '../lib/photo.js'
import ParcelPass from '../components/ParcelPass.jsx'
import DeliveryChat from '../components/DeliveryChat.jsx'
import PhotoProof from '../components/PhotoProof.jsx'
import Unavailable from '../components/Unavailable.jsx'
import { capacityUnavailable } from '../lib/availability.js'
import RatingForm from '../components/RatingForm.jsx'
import { isSenderOf, isCarrierOf, deliveryChoices, hidesSenderName, SENDER_HIDDEN } from '../lib/access.js'

// Reasons a sender or carrier can give when reporting a problem.
const PROBLEMS = [
  'The parcel arrived damaged',
  'The parcel was not delivered',
  'Something else went wrong',
]

// Reasons for cancelling before pickup (either person).
const CANCEL_REASONS = [
  'Plans changed',
  'We could not agree a pickup time or place',
  'Something else',
]

// The chat closes once a delivery has ended without going ahead.
const CHAT_CLOSED = [DELIVERY.DECLINED, DELIVERY.CANCELLED, DELIVERY.REFUNDED]

// How many progress stops are complete for each delivery status.
const STOPS = ['Accepted', 'Picked up', 'Delivered', 'Paid']
// The same steps before they happen, so the current one reads as "to do".
const TODO = ['Accept', 'Pick up', 'Deliver', 'Pay']
const REACHED = {
  [DELIVERY.AWAITING_ACCEPT]: 0,
  [DELIVERY.AWAITING_PICKUP]: 1,
  [DELIVERY.IN_TRANSIT]: 2,
  [DELIVERY.DELIVERED]: 4,
  [DELIVERY.DISPUTED]: 2,
  [DELIVERY.CANCELLED]: 1,
}
// Statuses where one step is "in progress" (highlighted on the tracker).
const STILL_MOVING = [
  DELIVERY.AWAITING_ACCEPT, DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT, DELIVERY.DISPUTED,
]

// "So far": what has happened on this delivery, as dots on a thin line,
// newest at the top, with the time wherever the app records one (when the
// request was sent, and when it was delivered). While the delivery is still
// moving, the next step sits at the top as a dashed dot, the same "waiting"
// look as a button that is not ready. Built only from the delivery itself,
// so it is the same for both people and follows live updates.
function happened({ delivery: d, shipment, journey, amount }) {
  const sender = isolate(shipment.senderName)
  const carrier = isolate(journey.carrierName)
  const list = [{ text: `Request sent to ${carrier}`, at: d.createdAt }]
  const booked = ![DELIVERY.AWAITING_ACCEPT, DELIVERY.DECLINED].includes(d.status)
  if (d.senderAccepted && !booked) list.push({ text: `${sender} accepted` })
  if (d.carrierAccepted && !booked) list.push({ text: `${carrier} accepted` })
  if (booked) list.push({ text: `Both accepted. ${amount} held by RaastaShare` })
  const pickupProblem = /pickup code/.test(d.disputeReason ?? '')
  if ([DELIVERY.IN_TRANSIT, DELIVERY.DELIVERED].includes(d.status) || (d.status === DELIVERY.DISPUTED && !pickupProblem)) {
    list.push({ text: `Picked up by ${carrier}` })
  }
  if (d.status === DELIVERY.DELIVERED) list.push({ text: `Delivered. ${amount} paid to ${carrier}`, at: d.deliveredAt })
  if (d.status === DELIVERY.DISPUTED) list.push({ text: `${d.disputeReason}. ${amount} frozen for an admin`, problem: true })
  if (d.status === DELIVERY.REFUNDED) list.push({ text: `An admin refunded ${amount} to ${sender}` })
  if (d.status === DELIVERY.CANCELLED) {
    list.push({ text: `Cancelled by ${d.cancelledBy === 'carrier' ? carrier : sender}. ${amount} refunded to ${sender}` })
  }
  if (d.status === DELIVERY.DECLINED) {
    list.push({ text: d.expired ? `Expired: ${carrier}'s departure time passed` : `${carrier} declined` })
  }
  return list.reverse() // newest first
}

// One dot on the line, with the line running down to the next dot.
function Dot({ last, className }) {
  return (
    <>
      {!last && <span aria-hidden="true" className="absolute bottom-0 left-[0.4375rem] top-4 w-0.5 bg-line" />}
      <span aria-hidden="true" className={`relative mt-1 size-3.5 rounded-full ${className}`} />
    </>
  )
}

function SoFar({ events, next, live }) {
  return (
    <div className="mt-5 border-t border-line pt-4" data-testid="so-far">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">So far</h2>
        {live && <span className="rounded-control bg-brand px-2 py-0.5 stamp text-sm text-white">Live</span>}
      </div>
      <ol className="mt-3">
        {next && (
          <li className="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-3 pb-4">
            <Dot className="border-2 border-dashed border-muted bg-paper" />
            <p data-testid="next-step" className="font-bold">{next}</p>
          </li>
        )}
        {events.map((event, index) => (
          <li key={event.text} className="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0">
            <Dot last={index === events.length - 1} className={event.problem ? 'bg-fail' : 'bg-brand-ink'} />
            <p className={`flex flex-wrap justify-between gap-x-3 ${event.problem ? 'text-fail' : ''}`}>
              <span className="min-w-0">{event.text}</span>
              {event.at && <time className="text-sm text-muted tabular-nums" dateTime={event.at}>{formatShort(event.at)}</time>}
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}

// "Accepted" where the Accept button was. When it has just been pressed, the
// badge settles in from the right (the button's side) instead of replacing
// the button in one frame (.settle-in in src/index.css).
function AcceptedBadge({ animate }) {
  return (
    <span className={`inline-block ${animate ? 'settle-in origin-right' : ''}`}>
      <StatusBadge status="Accepted" />
    </span>
  )
}

// A 4-digit code input with its confirm button. onSubmit returns false for a
// wrong code, and the box then shakes.
function CodeForm({ id, label, buttonText, onSubmit }) {
  const [code, setCode] = useState('')
  const input = useRef(null)
  function handleSubmit(e) {
    e.preventDefault()
    // onSubmit may answer at once (codes in this browser) or a moment later
    // (shared backend: the server checks the code).
    Promise.resolve(onSubmit(code)).then((result) => {
      if (result === false) shake(input.current)
    })
    setCode('')
  }
  return (
    <form className="mt-4" onSubmit={handleSubmit}>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex flex-wrap gap-3">
        <input id={id} ref={input} className="field w-36 text-center font-mono text-2xl font-semibold tracking-[0.3em]"
          inputMode="numeric" enterKeyHint="go" maxLength={4} autoComplete="one-time-code" value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <button type="submit" className="btn btn-primary" data-testid={`${id}-submit`}>
          {buttonText}
        </button>
      </div>
    </form>
  )
}

// One delivery in the picker.
// Short, so it is not cut off on a phone; the details are under the picker.
function DeliveryOption({ delivery: d, labels }) {
  return <option value={d.id}>{labels.get(d.id)}</option>
}

// Only the carrier enters the codes (entering the delivery code releases the
// money). Anyone else signed in sees a one-tap switch to the carrier instead.
function CarrierOnly({ carrierName, setProfile }) {
  return (
    <div className="mt-4 rounded-control bg-sunk px-3 py-3">
      <p>Only <strong>{carrierName}</strong> (the carrier) enters this code.</p>
      {setProfile && (
        <button type="button" className="btn btn-secondary mt-3" data-testid="switch-to-carrier"
          onClick={() => setProfile({ role: 'carrier', name: carrierName })}>
          Switch to {buttonName(carrierName, 'the carrier')}
        </button>
      )}
    </div>
  )
}

// Who sees what in a code step. The code is a secret between the sender's
// side and the carrier: the sender sees it (and, for delivery, passes it on to
// the receiver), and the carrier must hear it at the handover and type it in.
// So the carrier never sees the code on their own screen.
function CodeStep({ kind, code, codeTestId, formId, buttonText, onSubmit, shipment, journey, isSender, isCarrier, setProfile, torn = false }) {
  const sender = shipment.senderName
  const carrier = journey.carrierName
  return (
    <>
      {isSender && (
        <div className="mt-4">
          <ParcelPass kind={kind} code={code} codeTestId={codeTestId} shipment={shipment} journey={journey} flip torn={torn} />
        </div>
      )}
      {isCarrier ? (
        <>
          <CodeForm id={formId} buttonText={buttonText} onSubmit={onSubmit}
            label={kind === 'Pickup' ? `Pickup code from ${sender}` : 'Delivery code from the receiver'} />
          {/* Demo shortcut: the code is on the sender's screen */}
          {setProfile ? (
            <p className="mt-3 text-sm text-muted">
              In this demo, the code is on {sender}'s screen.{' '}
              <button type="button" className="font-bold text-brand-ink underline underline-offset-2" data-testid="switch-to-sender"
                onClick={() => setProfile({ role: 'sender', name: sender })}>
                Switch to {buttonName(sender, 'the sender')}
              </button>
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted">Ask {sender} for the code shown on their screen.</p>
          )}
        </>
      ) : (
        <CarrierOnly carrierName={carrier} setProfile={setProfile} />
      )}
      {!isSender && !isCarrier && (
        <p className="mt-3 text-sm text-muted">Only {sender} (the sender) can see the {kind.toLowerCase()} code.</p>
      )}
    </>
  )
}

export default function Delivery({ state, save, id, profile, setProfile, reload }) {
  // Message shown after an action, e.g. "Wrong code".
  const [message, setMessage] = useState(null) // { ok: true/false, text }
  const [shownMessage, messageLeaving] = useExit(message)
  // "Report a problem" opens a short form first: nothing is frozen until the
  // reason is chosen and confirmed.
  // The form belongs to one delivery (its id), so it never carries over when
  // another delivery is picked: the page itself stays open in between.
  const [reportingFor, setReportingFor] = useState(null)
  const [problem, setProblem] = useState('')
  const [problemDetail, setProblemDetail] = useState('')
  // "Cancel before pickup" also opens a short form first.
  const [cancellingFor, setCancellingFor] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [photoProblem, setPhotoProblem] = useState('')
  // The newest data, for saving after waiting (a photo upload): by then
  // live updates may have brought other people's changes.
  const latest = useRef(state)
  latest.current = state

  // Is the signed-in demo person the sender or the carrier of a delivery?
  const shipmentOf = (d) => state.shipments.find((s) => s.id === d.shipmentId)
  const journeyOf = (d) => state.journeys.find((j) => j.id === d.journeyId)
  // A real account that is not the admin sees only its own deliveries: the
  // picker, an address-bar link and the fallback all use the same list. The
  // demo and the admin see every delivery.
  const { deliveries, mine, others, delivery } = deliveryChoices(state, profile, setProfile, id)
  const labels = pickerLabels(deliveries.map((d) => {
    const s = shipmentOf(d)
    return { id: d.id, base: `${codeOf(s.origin)} to ${codeOf(s.destination)}, ${s.weightKg} kg`, at: d.createdAt }
  }))

  // Motion is only for what changes while this page is open: a step card
  // rises in when the step changes, and an "Accepted" badge settles in when
  // someone accepts. Opening the page (or another delivery) shows everything
  // in place. So remember how the delivery looked when it was opened.
  const snapshot = (d) => ({ id: d?.id, status: d?.status, senderAccepted: d?.senderAccepted, carrierAccepted: d?.carrierAccepted })
  const [opened, setOpened] = useState(() => snapshot(delivery))
  if (delivery && opened.id !== delivery.id) setOpened(snapshot(delivery))
  const sameDelivery = delivery && opened.id === delivery.id
  const rise = sameDelivery && delivery.status !== opened.status ? 'enter-rise follow-through' : ''
  const justAccepted = (who) => sameDelivery && delivery[`${who}Accepted`] && !opened[`${who}Accepted`]

  // Idea 36: when the sender's pass has been used (the carrier confirmed the
  // pickup or delivery code while the sender's page is open), its code stub
  // tears off along the dashed line before the next step comes in. useExit
  // keeps the old step on screen 900ms for that; reduced motion skips it.
  const senderHere = delivery && isSenderOf(profile, shipmentOf(delivery))
  const [pickupPassId, pickupPassLeaving] = useExit(senderHere && delivery.status === DELIVERY.AWAITING_PICKUP ? delivery.id : null, 900)
  const [deliveryPassId, deliveryPassLeaving] = useExit(senderHere && delivery.status === DELIVERY.IN_TRANSIT ? delivery.id : null, 900)
  const tornPickup = senderHere && pickupPassLeaving && pickupPassId === delivery.id && delivery.status === DELIVERY.IN_TRANSIT
  const tornDelivery = senderHere && deliveryPassLeaving && deliveryPassId === delivery.id && delivery.status === DELIVERY.DELIVERED

  if (!delivery) {
    return (
      <div>
        <PageHeader title="Delivery" />
        <div className="card">
          <p>No deliveries yet. Request a carrier on the Matches page to start one.</p>
          <a href="#/matches" className="btn btn-primary mt-4">Go to matches</a>
        </div>
      </div>
    )
  }

  const shipment = state.shipments.find((s) => s.id === delivery.shipmentId)
  const journey = state.journeys.find((j) => j.id === delivery.journeyId)
  const amount = formatPKR(delivery.price)

  // A carrier's own offer does not show the sender's name until the sender has
  // accepted; a request the sender sent shows it. "shown" is for the screen;
  // "shipment" keeps the real name for actions.
  const hideSender = hidesSenderName(profile, delivery)
  const shown = hideSender ? { ...shipment, senderName: SENDER_HIDDEN } : shipment

  // Is the signed-in demo person one of the two people in this delivery?
  const isSender = isSenderOf(profile, shipment)
  const isCarrier = isCarrierOf(profile, journey)

  // Save a changed copy of this delivery (and optionally a new shipment status).
  function update(changes, shipmentChanges) {
    save({
      ...state,
      deliveries: state.deliveries.map((d) => (d.id === delivery.id ? { ...d, ...changes } : d)),
      shipments: state.shipments.map((s) =>
        s.id === shipment.id && shipmentChanges ? { ...s, ...shipmentChanges } : s),
    })
  }

  // Common fields sent to Make.com / Google Sheets.
  const record = {
    deliveryId: delivery.id, shipmentId: shipment.id,
    senderName: shipment.senderName, carrierName: journey.carrierName,
    origin: shipment.origin, destination: shipment.destination,
    weightKg: shipment.weightKg, price: delivery.price,
  }

  // ---- Step 1: acceptance ----------------------------------------------
  // Booking the space, declining and withdrawing all depend on how much room
  // the trips have left. If that is unavailable, none of them goes ahead.
  const noCapacity = capacityUnavailable(state)
  const noCapacityMessage = { ok: false, text: 'Space left on trips is unavailable right now, so this cannot go ahead safely. Use "Try again" above, then repeat it.' }

  function handleAccept(who) {
    // The carrier has already left: this request can no longer go ahead.
    if (!isAvailable(journey)) {
      setMessage({ ok: false, text: `${isolate(journey.carrierName)}'s departure time has passed, so this request can no longer be accepted. Choose another carrier on the Matches page.` })
      return
    }
    const senderAccepted = who === 'sender' ? true : delivery.senderAccepted
    const carrierAccepted = who === 'carrier' ? true : delivery.carrierAccepted

    // The second "Accept" books the space. Check it is still free: since this
    // request was sent, the carrier may have agreed to carry other parcels.
    if (senderAccepted && carrierAccepted) {
      if (noCapacity) { setMessage(noCapacityMessage); return }
      const spaceLeft = withSpaceLeft(state).find((j) => j.id === journey.id).spareKg
      if (spaceLeft < shipment.weightKg) {
        setMessage({ ok: false, text: `${isolate(journey.carrierName)} has only ${spaceLeft} kg spare left after other parcels were booked, so this ${shipment.weightKg} kg parcel no longer fits. ${isolate(journey.carrierName)} can decline, or ${isolate(shipment.senderName)} can withdraw and choose another carrier.` })
        return
      }
    }

    if (posthogEnabled) {
      posthog.capture('delivery_acceptance_recorded', {
        shipment_ref: shipment.id,
        accepted_by: who,
        match_confirmed: senderAccepted && carrierAccepted,
      })
    }

    if (senderAccepted && carrierAccepted) {
      // Both accepted: create the two one-time codes and hold the payment.
      // (Shared backend: the server makes the codes, so the carrier's phone
      // never has them.)
      const pickupOtp = serverEnabled ? null : generateOtp()
      const deliveryOtp = serverEnabled ? null : generateDifferentOtp(pickupOtp)
      update({
        senderAccepted, carrierAccepted, pickupOtp, deliveryOtp,
        status: DELIVERY.AWAITING_PICKUP, escrow: ESCROW.HELD,
      })
      // Booked: the one moment both sides have said yes. The message carries
      // the success tick (see below).
      setMessage({ ok: true, booked: true, text: `Match confirmed. ${amount} is now held safely by RaastaShare.` })
      sendToWebhook('match', { ...record, escrow: ESCROW.HELD },
        `Match accepted: ${shipment.senderName} and ${journey.carrierName}`)
    } else {
      update({ senderAccepted, carrierAccepted })
      setMessage(null)
    }
  }

  // Carrier declines: this carrier is not offered the parcel again, and the
  // next-ranked carrier is offered on the Matches page. The parcel goes back
  // to "Carriers found" if another carrier still fits, and to "Unmatched –
  // Retrying" only if none does (the same check as "Withdraw request").
  function handleDecline() {
    if (noCapacity) { setMessage(noCapacityMessage); return }
    const rejectedJourneyIds = [...shipment.rejectedJourneyIds, journey.id]
    const stillOpen = anotherCarrierFits(shipment, state, rejectedJourneyIds)
    update(
      { status: DELIVERY.DECLINED },
      { status: stillOpen ? STATUS.FOUND : STATUS.RETRYING, rejectedJourneyIds },
    )
    if (posthogEnabled) posthog.capture('delivery_request_declined', { shipment_ref: shipment.id })
    goTo(`matches/${shipment.id}`)
  }

  // The sender changes their mind before both have accepted: the request is
  // removed (no money has moved) and the parcel goes back to its carriers.
  // If the carrier had already accepted (they offered to carry it), they are
  // not offered this parcel again. The withdrawal is noted in the sync log.
  function handleWithdraw() {
    if (noCapacity) { setMessage(noCapacityMessage); return }
    const rejectedJourneyIds = delivery.carrierAccepted
      ? [...shipment.rejectedJourneyIds, journey.id] : shipment.rejectedJourneyIds
    const stillOpen = anotherCarrierFits(shipment, state, rejectedJourneyIds)
    save({
      ...state,
      deliveries: state.deliveries.filter((d) => d.id !== delivery.id),
      shipments: state.shipments.map((s) => (s.id !== shipment.id ? s
        : { ...s, rejectedJourneyIds, status: stillOpen ? STATUS.FOUND : STATUS.RETRYING })),
    })
    noteInSyncLog('request_withdrawn',
      `Request withdrawn by ${shipment.senderName}: ${shipment.origin} to ${shipment.destination}, carrier ${journey.carrierName}`)
    if (posthogEnabled) {
      posthog.capture('delivery_request_withdrawn', {
        shipment_ref: shipment.id,
        carrier_had_accepted: delivery.carrierAccepted,
      })
    }
    goTo(`matches/${shipment.id}`)
  }

  // One line saying who acts next, so it is clear whose turn it is.
  function nextStep() {
    const sender = isolate(shown.senderName)
    const carrier = isolate(journey.carrierName)
    switch (delivery.status) {
      case DELIVERY.AWAITING_ACCEPT: {
        const waiting = [!delivery.senderAccepted && sender, !delivery.carrierAccepted && carrier].filter(Boolean)
        // Both accepted at the same moment: the server is booking it now.
        if (waiting.length === 0) return 'Both have accepted. Reload the page to see the pickup code step.'
        return waiting.length === 2
          ? `Next: ${sender} and ${carrier} both accept. Nothing is paid until both have.`
          : `Next: ${waiting[0]} accepts. Nothing is paid until both have.`
      }
      case DELIVERY.AWAITING_PICKUP:
        return `Next: at pickup, ${sender} reads the pickup code to ${carrier}, who enters it.`
      case DELIVERY.IN_TRANSIT:
        return `Next: when the parcel arrives, the receiver reads the delivery code to ${carrier}, who enters it to release ${amount}.`
      case DELIVERY.DISPUTED:
        return `Next: a person on the Admin page decides who gets ${amount}.`
      default:
        return null
    }
  }
  const next = nextStep()
  const saving = calculateSaving(shipment.weightKg, shipment.origin, shipment.destination)

  // ---- Shared backend: the server checks the code ---------------------
  // Same messages as below; the server keeps the wrong-code count and
  // freezes the payment after MAX_CODE_TRIES wrong codes.
  async function checkOnServer(kind, code) {
    const result = await enterCode(delivery.id, kind, code)
    reload()
    if (result.error) {
      setMessage({ ok: false, text: result.error })
      return false
    }
    const isPickup = kind === 'pickup'
    if (result.outcome === 'ok') {
      if (isPickup) {
        if (posthogEnabled) posthog.capture('pickup_confirmed', { shipment_ref: shipment.id })
        setMessage({ ok: true, text: 'Pickup confirmed. The parcel is on its way.' })
      } else {
        const deliveredAt = new Date().toISOString()
        setMessage({ ok: true, text: `Delivery confirmed. ${amount} released to ${isolate(journey.carrierName)}.` })
        if (posthogEnabled) posthog.capture('delivery_confirmed', { shipment_ref: shipment.id })
        sendToWebhook('delivery', { ...record, escrow: ESCROW.RELEASED, deliveredAt },
          `Delivery completed: ${amount} released to ${journey.carrierName}`)
      }
      return true
    }
    if (result.outcome === 'frozen') {
      const reason = `${MAX_CODE_TRIES} wrong ${kind} codes were entered`
      setMessage({ ok: false, text: `Wrong ${kind} code again. After ${MAX_CODE_TRIES} wrong codes, ${amount} is frozen and an admin will check this delivery.` })
      if (posthogEnabled) posthog.capture('delivery_disputed', { shipment_ref: shipment.id, dispute_source: `maximum_${kind}_code_attempts` })
      sendToWebhook('dispute', { ...record, escrow: ESCROW.FROZEN },
        `Dispute raised: ${reason}, ${shipment.origin} to ${shipment.destination}`)
      return false
    }
    const left = result.triesLeft
    const tries = `${left} ${left === 1 ? 'try' : 'tries'} left.`
    setMessage({ ok: false, text: isPickup
      ? `Wrong pickup code. The parcel has not been handed over. ${tries} Ask ${isolate(shipment.senderName)} to read the code again.`
      : `Wrong delivery code. ${amount} stays held safely by RaastaShare. ${tries} Ask the receiver to read the code again.` })
    return false
  }

  // ---- Step 2: pickup code ---------------------------------------------
  function handlePickup(code) {
    if (serverEnabled) return checkOnServer('pickup', code)
    if (code === delivery.pickupOtp) {
      update({ status: DELIVERY.IN_TRANSIT })
      if (posthogEnabled) posthog.capture('pickup_confirmed', { shipment_ref: shipment.id })
      setMessage({ ok: true, text: 'Pickup confirmed. The parcel is on its way.' })
    } else {
      // Wrong code: the parcel is not handed over. Like the delivery code,
      // after MAX_CODE_TRIES wrong codes the delivery goes to an admin
      // (escrow frozen), so the 4-digit code cannot simply be guessed.
      const tries = (delivery.wrongPickupAttempts ?? 0) + 1
      if (tries >= MAX_CODE_TRIES) {
        const reason = `${MAX_CODE_TRIES} wrong pickup codes were entered`
        update(
          { wrongPickupAttempts: tries, status: DELIVERY.DISPUTED, escrow: ESCROW.FROZEN, disputeReason: reason },
          { status: STATUS.DISPUTED },
        )
        setMessage({ ok: false, text: `Wrong pickup code again. After ${MAX_CODE_TRIES} wrong codes, ${amount} is frozen and an admin will check this delivery.` })
        if (posthogEnabled) posthog.capture('delivery_disputed', { shipment_ref: shipment.id, dispute_source: 'maximum_pickup_code_attempts' })
        sendToWebhook('dispute', { ...record, escrow: ESCROW.FROZEN },
          `Dispute raised: ${reason}, ${shipment.origin} to ${shipment.destination}`)
      } else {
        const left = MAX_CODE_TRIES - tries
        update({ wrongPickupAttempts: tries })
        setMessage({ ok: false, text: `Wrong pickup code. The parcel has not been handed over. ${left} ${left === 1 ? 'try' : 'tries'} left. Ask ${isolate(shipment.senderName)} to read the code again.` })
      }
      return false
    }
  }

  // ---- Step 3: delivery code -> escrow release --------------------------
  function handleDelivery(code) {
    if (serverEnabled) return checkOnServer('delivery', code)
    if (code === delivery.deliveryOtp) {
      const deliveredAt = new Date().toISOString()
      update(
        { status: DELIVERY.DELIVERED, escrow: ESCROW.RELEASED, deliveredAt },
        { status: STATUS.DELIVERED },
      )
      setMessage({ ok: true, text: `Delivery confirmed. ${amount} released to ${isolate(journey.carrierName)}.` })
      if (posthogEnabled) posthog.capture('delivery_confirmed', { shipment_ref: shipment.id })
      sendToWebhook('delivery', { ...record, escrow: ESCROW.RELEASED, deliveredAt },
        `Delivery completed: ${amount} released to ${journey.carrierName}`)
    } else {
      // Wrong code: the money stays in escrow. After MAX_CODE_TRIES wrong
      // codes the delivery goes to an admin (escrow frozen), so the 4-digit
      // code cannot simply be guessed.
      const tries = delivery.wrongAttempts + 1
      if (tries >= MAX_CODE_TRIES) {
        const reason = `${MAX_CODE_TRIES} wrong delivery codes were entered`
        update(
          { wrongAttempts: tries, status: DELIVERY.DISPUTED, escrow: ESCROW.FROZEN, disputeReason: reason },
          { status: STATUS.DISPUTED },
        )
        setMessage({ ok: false, text: `Wrong delivery code again. After ${MAX_CODE_TRIES} wrong codes, ${amount} is frozen and an admin will check this delivery.` })
        if (posthogEnabled) posthog.capture('delivery_disputed', { shipment_ref: shipment.id, dispute_source: 'maximum_delivery_code_attempts' })
        sendToWebhook('dispute', { ...record, escrow: ESCROW.FROZEN },
          `Dispute raised: ${reason}, ${shipment.origin} to ${shipment.destination}`)
      } else {
        const left = MAX_CODE_TRIES - tries
        update({ wrongAttempts: tries })
        setMessage({ ok: false, text: `Wrong delivery code. ${amount} stays held safely by RaastaShare. ${left} ${left === 1 ? 'try' : 'tries'} left. Ask the receiver to read the code again.` })
      }
      return false
    }
  }

  // ---- Dispute: freeze the escrow and hand over to a human admin --------
  function handleDispute() {
    setReportingFor(null)
    const detail = problemDetail.trim().slice(0, 200)
    update(
      { status: DELIVERY.DISPUTED, escrow: ESCROW.FROZEN, disputeReason: detail ? `${problem}: ${detail}` : problem },
      { status: STATUS.DISPUTED },
    )
    setMessage({ ok: false, text: `Problem reported. ${amount} is frozen until an admin reviews it.` })
    if (posthogEnabled) posthog.capture('delivery_disputed', { shipment_ref: shipment.id, dispute_source: 'reported_problem', problem_category: problem })
    sendToWebhook('dispute', { ...record, escrow: ESCROW.FROZEN },
      `Dispute raised: ${shipment.origin} to ${shipment.destination}`)
  }

  // ---- Cancel before pickup: the money goes back to the sender -----------
  // Either person, after both accepted and before the parcel is handed over.
  // The parcel goes back to its carriers, without this one.
  async function handleCancel() {
    setCancellingFor(null)
    const who = isSender ? 'sender' : 'carrier'
    const refunded = `Cancelled. ${amount} was refunded to ${isolate(shipment.senderName)}, and the parcel is back on the Matches page.`
    if (serverEnabled) {
      const result = await cancelDelivery(delivery.id, cancelReason)
      reload()
      if (result?.error) { setMessage({ ok: false, text: result.error }); return }
      setMessage({ ok: true, text: refunded })
    } else {
      const rejectedJourneyIds = [...shipment.rejectedJourneyIds, journey.id]
      const stillOpen = anotherCarrierFits(shipment, state, rejectedJourneyIds)
      update(
        { status: DELIVERY.CANCELLED, escrow: ESCROW.REFUNDED, cancelledBy: who, cancelReason },
        { status: stillOpen ? STATUS.FOUND : STATUS.RETRYING, rejectedJourneyIds },
      )
      setMessage({ ok: true, text: refunded })
    }
    noteInSyncLog('delivery_cancelled',
      `Delivery cancelled by the ${who} before pickup: ${shipment.origin} to ${shipment.destination} (${cancelReason})`)
    if (posthogEnabled) posthog.capture('delivery_cancelled_before_pickup', { shipment_ref: shipment.id, cancelled_by: who, cancel_reason: cancelReason })
  }

  // ---- Chat ---------------------------------------------------------------
  function sendMessage(body) {
    const note = {
      id: makeId('m'), deliveryId: delivery.id, authorName: profile.name, authorRole: profile.role,
      body, createdAt: new Date().toISOString(),
    }
    save({ ...state, messages: [...state.messages, note] })
    if (posthogEnabled) posthog.capture('delivery_message_sent', { shipment_ref: shipment.id, author_role: profile.role })
  }

  // ---- Rating after delivery ------------------------------------------------
  function rate(stars, comment) {
    const other = isSender ? journey.carrierName : shipment.senderName
    const rating = {
      id: `${delivery.id}-${profile.role}`, deliveryId: delivery.id, raterRole: profile.role,
      raterName: profile.name, ratedName: other, stars, comment, createdAt: new Date().toISOString(),
    }
    save({ ...state, ratings: [...state.ratings, rating] })
    if (posthogEnabled) posthog.capture('delivery_rated', { shipment_ref: shipment.id, rater_role: profile.role, stars })
  }

  // ---- Photo proof ------------------------------------------------------------
  // The photo is made smaller first. In this browser it is kept as data; on
  // the shared backend it is uploaded to a private folder for this delivery.
  async function addPhoto(kind, file) {
    setPhotoProblem('')
    let value
    try {
      if (serverEnabled) {
        const result = await uploadPhoto(delivery.id, kind, await shrinkToBlob(file))
        if (result.error) { setPhotoProblem(result.error); return }
        value = result.path
      } else {
        value = await shrinkToDataUrl(file)
      }
    } catch {
      setPhotoProblem('That photo could not be read. Try taking it again, or choose a JPEG or PNG.')
      return
    }
    const field = kind === 'pickup' ? 'pickupPhoto' : 'dropoffPhoto'
    const now = latest.current
    save({ ...now, deliveries: now.deliveries.map((d) => (d.id === delivery.id ? { ...d, [field]: value } : d)) })
    if (posthogEnabled) posthog.capture('delivery_photo_added', { shipment_ref: shipment.id, photo_kind: kind })
  }

  const active = [DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT].includes(delivery.status)
  const reporting = reportingFor === delivery.id
  const cancelling = cancellingFor === delivery.id
  const takesPart = isSender || isCarrier
  const chatMessages = state.messages.filter((m) => m.deliveryId === delivery.id)
  const people = `${isolate(shown.senderName)} and ${isolate(journey.carrierName)}`
  const photosShown = [DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT, DELIVERY.DELIVERED,
    DELIVERY.DISPUTED, DELIVERY.REFUNDED].includes(delivery.status)

  return (
    <div>
      <PageHeader title="Delivery">
        In this demo the sender sees the codes on this screen. A live service would send them by SMS.
      </PageHeader>

      {noCapacity && (
        <div className="mb-6 max-w-xl">
          <Unavailable what="Space left on trips" onRetry={reload} testId="capacity-unavailable" />
        </div>
      )}

      {/* Pick which delivery to look at */}
      <div className="mb-6 max-w-xl">
        <label className="label" htmlFor="deliveryPicker">Delivery</label>
        <select id="deliveryPicker" className="field" value={delivery.id}
          onChange={(e) => { setMessage(null); goTo(`delivery/${e.target.value}`) }}>
          {mine.length > 0 && (
            <optgroup label="Yours">
              {mine.map((d) => <DeliveryOption key={d.id} delivery={d} labels={labels} />)}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label={mine.length > 0 ? 'Others' : 'All deliveries'}>
              {others.map((d) => <DeliveryOption key={d.id} delivery={d} labels={labels} />)}
            </optgroup>
          )}
        </select>
        <p className="hint" data-testid="delivery-details">
          Sent by {hidesSenderName(profile, delivery) ? SENDER_HIDDEN : shipmentOf(delivery).senderName}, started {formatShort(delivery.createdAt)}. {delivery.status}.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {/* Progress along the route, then what has happened so far. A
              plain section, not a card: the step card below is the one box
              that asks for something (DESIGN.md > Surfaces and layout). */}
          <section data-testid="trip">
            {/* Keyed by delivery, so switching deliveries redraws the tracker
                instead of sliding from one delivery's progress to another's */}
            <RouteLine key={delivery.id} origin={shipment.origin} destination={shipment.destination}
              stops={STOPS} todo={TODO} reached={REACHED[delivery.status] ?? 0}
              showCurrent={STILL_MOVING.includes(delivery.status)}
              problem={delivery.status === DELIVERY.DISPUTED} />
            <p className="mt-4 text-muted">
              {shipment.weightKg} kg {shipment.itemType.toLowerCase()} from {isolate(shown.senderName)},
              carried by {isolate(journey.carrierName)} {travelBy(journey.vehicleType)}, departing {formatDateTime(journey.departure)}.
            </p>
            {/* Whose turn it is sits at the top of the list */}
            <SoFar events={happened({ delivery, shipment: shown, journey, amount })} next={next}
              live={STILL_MOVING.includes(delivery.status)} />
          </section>

          {/* Result of the last action. It fades out quickly when cleared (idea 29). */}
          {shownMessage && (
            <p role={messageLeaving ? undefined : 'alert'} data-testid={messageLeaving ? undefined : 'delivery-message'}
              aria-hidden={messageLeaving || undefined} key={shownMessage.text}
              className={`rounded-control px-4 py-3 font-bold ${messageLeaving ? 'leave-fade' : 'fade-in-quick'} ${shownMessage.booked ? 'flex items-center gap-3' : ''} ${
                shownMessage.ok ? 'bg-brand-tint text-brand-ink' : 'bg-fail-tint text-fail'}`}>
              {/* Booked: the message appears quickly (150ms) so it does not hold
                  the tick back; the tick grows in, its check draws, and phones
                  that can vibrate tap twice as the check completes. The pickup
                  card and the tracker's road move at the same moment, so the
                  whole page answers the second "Accept" as one change. */}
              {shownMessage.booked && <SuccessTick animate />}
              {shownMessage.booked ? <span>{shownMessage.text}</span> : shownMessage.text}
            </p>
          )}

          {/* Step 1: both sides accept */}
          {delivery.status === DELIVERY.AWAITING_ACCEPT && (
            <section className={`card ${rise}`} data-testid="step-accept">
              <h2 className="text-xl font-bold">Accept the match</h2>
              <p className="mt-1 text-muted">
                Both people must accept before any money moves. You can only answer for the
                person you are signed in as.
              </p>
              <div className="mt-4 space-y-3">
                {/* The sender's row: only the sender can accept here */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-sunk px-3 py-3">
                  <p>{hideSender ? <strong>Sender</strong> : <><strong>{shipment.senderName}</strong> (sender)</>}</p>
                  {delivery.senderAccepted ? <AcceptedBadge animate={justAccepted('sender')} />
                    : isSender ? (
                      <button type="button" className="btn btn-primary" data-testid="accept-sender"
                        onClick={() => handleAccept('sender')}>Accept</button>
                    ) : setProfile ? (
                      <button type="button" className="btn btn-secondary" data-testid="switch-to-sender"
                        onClick={() => setProfile({ role: 'sender', name: shipment.senderName })}>
                        Switch to {buttonName(shown.senderName, 'the sender')}
                      </button>
                    ) : (
                      <p className="text-muted" data-testid="waiting-sender">Waiting for {shown.senderName}</p>
                    )}
                </div>
                {/* The carrier's row: only the carrier can accept or decline here */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-sunk px-3 py-3">
                  <p><strong>{journey.carrierName}</strong> (carrier)</p>
                  {delivery.carrierAccepted ? <AcceptedBadge animate={justAccepted('carrier')} />
                    : isCarrier ? (
                      <div className="flex flex-wrap gap-3">
                        <button type="button" className="btn btn-primary" data-testid="accept-carrier"
                          onClick={() => handleAccept('carrier')}>Accept</button>
                        <button type="button" className="btn btn-danger" data-testid="decline-carrier"
                          onClick={handleDecline}>Decline</button>
                      </div>
                    ) : setProfile ? (
                      <button type="button" className="btn btn-secondary" data-testid="switch-to-carrier"
                        onClick={() => setProfile({ role: 'carrier', name: journey.carrierName })}>
                        Switch to {buttonName(journey.carrierName, 'the carrier')}
                      </button>
                    ) : (
                      <p className="text-muted" data-testid="waiting-carrier">Waiting for {journey.carrierName}</p>
                    )}
                </div>
              </div>
              {/* The sender may take the request back while nothing is agreed */}
              {isSender && (
                <button type="button" className="btn btn-secondary mt-4" data-testid="withdraw-request"
                  onClick={handleWithdraw}>
                  Withdraw request
                </button>
              )}
            </section>
          )}

          {/* Step 2: pickup code */}
          {(delivery.status === DELIVERY.AWAITING_PICKUP || tornPickup) && (
            <section className={`card ${tornPickup ? '' : rise}`} data-testid={tornPickup ? undefined : 'step-pickup'}>
              <h2 className="text-xl font-bold">Pickup</h2>
              <p className="mt-1 text-muted">
                {isolate(shipment.senderName)} reads the pickup code to {isolate(journey.carrierName)} when handing over the parcel.
              </p>
              <CodeStep kind="Pickup" code={delivery.pickupOtp} codeTestId="pickup-otp" formId="pickup-code"
                buttonText="Confirm pickup" onSubmit={handlePickup} shipment={shipment} journey={journey}
                isSender={isSender} isCarrier={isCarrier} setProfile={setProfile} torn={tornPickup} />
            </section>
          )}

          {/* Step 3: delivery code */}
          {((delivery.status === DELIVERY.IN_TRANSIT && !tornPickup) || tornDelivery) && (
            <section className={`card ${tornDelivery ? '' : rise}`} data-testid={tornDelivery ? undefined : 'step-delivery'}>
              <h2 className="text-xl font-bold">Delivery</h2>
              <p className="mt-1 text-muted">
                {isolate(shipment.senderName)} passes the delivery code to the receiver, who reads it to {isolate(journey.carrierName)} once the parcel arrives safely.
              </p>
              <CodeStep kind="Delivery" code={delivery.deliveryOtp} codeTestId="delivery-otp" formId="delivery-code"
                buttonText="Confirm delivery" onSubmit={handleDelivery} shipment={shipment} journey={journey}
                isSender={isSender} isCarrier={isCarrier} setProfile={setProfile} torn={tornDelivery} />
            </section>
          )}

          {/* Finished states */}
          {delivery.status === DELIVERY.DELIVERED && !tornDelivery && (
            <section className={`card ${rise} border-brand-ink bg-brand-tint`} data-testid="step-done">
              {/* The tick draws itself only right after the delivery code is
                  confirmed, not every time a finished delivery is opened. */}
              <h2 className="flex items-center gap-3 text-xl font-bold text-brand-ink">
                <SuccessTick animate={message?.ok === true} />
                Delivered and paid
              </h2>
              <p className="mt-1">
                {amount} was released to {isolate(journey.carrierName)}
                {delivery.deliveredAt ? ` on ${formatDateTime(delivery.deliveredAt)}` : ''}.
              </p>
              <p className="mt-2" data-testid="outcome">
                {saving > 0
                  ? `${isolate(shipment.senderName)} paid about ${formatPKR(saving)} less than our ${formatPKR(courierFee(shipment.origin, shipment.destination))} courier estimate, and ${isolate(journey.carrierName)} earned ${amount} on a trip that was happening anyway.`
                  : `${isolate(journey.carrierName)} earned ${amount} on a trip that was happening anyway.`}
              </p>
              {takesPart && (
                <RatingForm key={`${delivery.id}-${profile.role}-${profile.name}`}
                  otherName={isolate(isSender ? journey.carrierName : shipment.senderName)}
                  given={ratingBy(state.ratings, delivery.id, profile.role)}
                  received={ratingBy(state.ratings, delivery.id, isSender ? 'carrier' : 'sender')}
                  canRate onRate={rate} />
              )}
              <a href="#/dashboard" className="btn btn-secondary mt-4">See the dashboard</a>
            </section>
          )}
          {delivery.status === DELIVERY.DISPUTED && (
            <section className={`card ${rise} border-fail bg-fail-tint`}>
              <h2 className="text-xl font-bold text-fail">Under admin review</h2>
              <p className="mt-1">{delivery.disputeReason}. The payment is frozen until a person decides.</p>
              <a href="#/admin" className="btn btn-secondary mt-4">Open admin</a>
            </section>
          )}
          {delivery.status === DELIVERY.DECLINED && (
            <section className={`card ${rise}`}>
              <h2 className="text-xl font-bold">{delivery.expired ? 'Request expired' : 'Carrier declined'}</h2>
              <p className="mt-1">
                {delivery.expired
                  ? `${isolate(journey.carrierName)}'s departure time passed before both had accepted. `
                  : ''}
                No money moved. The next-ranked carrier is offered on the Matches page.
              </p>
              <a href={`#/matches/${shipment.id}`} className="btn btn-primary mt-4">See next carrier</a>
            </section>
          )}
          {delivery.status === DELIVERY.CANCELLED && (
            <section className={`card ${rise}`} data-testid="step-cancelled">
              <h2 className="text-xl font-bold">Cancelled before pickup</h2>
              <p className="mt-1">
                {delivery.cancelledBy === 'carrier' ? isolate(journey.carrierName) : isolate(shipment.senderName)} cancelled
                {delivery.cancelReason ? ` (${delivery.cancelReason.toLowerCase()})` : ''}.{' '}
                {amount} was refunded to {isolate(shipment.senderName)}.
              </p>
              {isSender && (
                <a href={`#/matches/${shipment.id}`} className="btn btn-primary mt-4">Choose another carrier</a>
              )}
            </section>
          )}
          {delivery.status === DELIVERY.REFUNDED && (
            <section className={`card ${rise}`}>
              <h2 className="text-xl font-bold">Refunded</h2>
              <p className="mt-1">An admin reviewed the dispute and returned {amount} to {isolate(shipment.senderName)}.</p>
            </section>
          )}

          {/* Report a problem (only while the delivery is under way), and
              cancel (only before pickup) */}
          {active && takesPart && !reporting && !cancelling && (
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-danger" data-testid="report-problem"
                onClick={() => { setProblem(''); setProblemDetail(''); setReportingFor(delivery.id) }}>
                Report a problem
              </button>
              {delivery.status === DELIVERY.AWAITING_PICKUP && (
                <button type="button" className="btn btn-secondary" data-testid="cancel-delivery"
                  onClick={() => { setCancelReason(''); setCancellingFor(delivery.id) }}>
                  Cancel before pickup
                </button>
              )}
            </div>
          )}
          {delivery.status === DELIVERY.AWAITING_PICKUP && cancelling && (
            <section className="card enter-rise" data-testid="cancel-form">
              {/* Opened by pressing "Cancel before pickup", so it always rises in. */}
              <h2 className="text-xl font-bold">Cancel before pickup</h2>
              <p className="mt-1">
                {amount} goes back to {isolate(shipment.senderName)}, and the parcel returns to the
                Matches page{isSender ? ' so you can choose another carrier' : ''}.{' '}
                {isolate(journey.carrierName)} will not be offered this parcel again.
              </p>
              <fieldset className="mt-3 space-y-1">
                <legend className="label">Why are you cancelling?</legend>
                {CANCEL_REASONS.map((text) => (
                  <label key={text} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 active:bg-sunk hover:bg-sunk">
                    <input type="radio" name="cancel-reason" className="size-5 shrink-0"
                      checked={cancelReason === text} onChange={() => setCancelReason(text)} />
                    <span>{text}</span>
                  </label>
                ))}
              </fieldset>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="btn btn-primary" disabled={!cancelReason}
                  onClick={handleCancel} data-testid="confirm-cancel">
                  Cancel and refund
                </button>
                <button type="button" className="btn btn-secondary" data-testid="cancel-form-close"
                  onClick={() => setCancellingFor(null)}>
                  Keep the delivery
                </button>
              </div>
            </section>
          )}
          {active && reporting && (
            <section className="card enter-rise border-fail" data-testid="report-form">
              {/* Opened by pressing "Report a problem", so it always rises in. */}
              <h2 className="text-xl font-bold">Report a problem</h2>
              <p className="mt-1">
                {amount} will be frozen until a person on the Admin page decides who gets it.
              </p>
              <fieldset className="mt-3 space-y-1">
                <legend className="label">What went wrong?</legend>
                {PROBLEMS.map((text) => (
                  <label key={text} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-2 active:bg-fail-tint hover:bg-fail-tint">
                    <input type="radio" name="problem" className="size-5 shrink-0 accent-fail"
                      checked={problem === text} onChange={() => setProblem(text)} />
                    <span>{text}</span>
                  </label>
                ))}
              </fieldset>
              <label className="label mt-3" htmlFor="problem-detail">Tell the admin more (optional)</label>
              <textarea id="problem-detail" data-testid="problem-detail" className="field min-h-20" rows={2}
                maxLength={200} value={problemDetail} onChange={(e) => setProblemDetail(e.target.value)} />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="btn btn-danger" disabled={!problem}
                  onClick={handleDispute} data-testid="confirm-problem">
                  Freeze payment and report
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setReportingFor(null)}>
                  Keep going
                </button>
              </div>
            </section>
          )}

          {/* Photo proof (private: the two people and the admin) */}
          {photosShown && (takesPart || profile.isAdmin) && (
            <PhotoProof delivery={delivery} isCarrier={isCarrier}
              canAddPickup={[DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT].includes(delivery.status)}
              canAddDropoff={[DELIVERY.IN_TRANSIT, DELIVERY.DELIVERED].includes(delivery.status)}
              onAdd={addPhoto} problem={photoProblem} />
          )}

          {/* Messages between the two people on this delivery */}
          {(takesPart || profile.isAdmin) ? (
            <DeliveryChat key={`${delivery.id}-${profile.role}-${profile.name}`} messages={chatMessages} me={takesPart ? profile : null} canWrite={takesPart}
              closed={CHAT_CLOSED.includes(delivery.status)}
              onSend={sendMessage} people={people} />
          ) : (
            <p className="text-sm text-muted" data-testid="chat-private">
              Messages and photos for this delivery are private to {people}.
            </p>
          )}
        </div>

        {/* Payment panel (the simulated escrow) */}
        <aside className="card h-fit" data-testid="escrow-panel">
          <h2 className="text-xl font-bold">Payment</h2>
          <p className="mt-2 font-display text-4xl font-bold tabular-nums text-brand-ink">{amount}</p>
          <p className="mt-2" data-testid="escrow-status"><StatusBadge status={delivery.escrow} /></p>
          <p className="mt-3 text-sm text-muted">
            RaastaShare holds the money safely once both sides accept, and pays the
            carrier only when the correct delivery code is entered. The payment is
            simulated in this demo.
          </p>
          {(delivery.wrongPickupAttempts ?? 0) > 0 && delivery.escrow === ESCROW.HELD && (
            <p className="mt-2 text-sm text-fail">
              Wrong pickup codes entered: {delivery.wrongPickupAttempts} of {MAX_CODE_TRIES}
            </p>
          )}
          {delivery.wrongAttempts > 0 && delivery.escrow === ESCROW.HELD && (
            <p className="mt-2 text-sm text-fail">
              Wrong delivery codes entered: {delivery.wrongAttempts} of {MAX_CODE_TRIES}
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}
