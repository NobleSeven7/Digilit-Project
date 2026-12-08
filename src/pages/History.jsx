// History page: everything the signed-in person has sent or carried, with
// their totals and their star rating.
import { useState } from 'react'
import { STATUS, DELIVERY } from '../data/constants.js'
import { courierFee } from '../lib/pricing.js'
import { formatCount, formatPKR, formatShort, isolate } from '../lib/format.js'
import { ratingReceived, ratingBy } from '../lib/ratings.js'
import PageHeader from '../components/PageHeader.jsx'
import RouteCodes from '../components/RouteCodes.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { StarRow } from '../components/Stars.jsx'
import { isSenderOf, isCarrierOf, hidesSenderName, SENDER_HIDDEN } from '../lib/access.js'

// One total at the top, like the Dashboard's numbers but smaller.
function Total({ label, value, note, testId }) {
  return (
    <div className="border-b border-line py-3 pr-3 [&:nth-last-child(-n+2)]:border-b-0 lg:border-b-0 lg:[&:not(:first-child)]:border-l lg:[&:not(:first-child)]:pl-5">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className="font-display text-3xl font-bold tracking-tight tabular-nums" data-testid={testId}>{value}</p>
      {note && <p className="text-sm text-muted max-sm:hidden">{note}</p>}
    </div>
  )
}

// How a delivery is filed in the list: finished well, still under way, or ended
// without a delivery (declined, cancelled, refunded, disputed).
const FILTERS = [
  ['all', 'All', () => true],
  ['active', 'In progress', (d) => [DELIVERY.AWAITING_ACCEPT, DELIVERY.AWAITING_PICKUP, DELIVERY.IN_TRANSIT].includes(d.status)],
  ['delivered', 'Delivered', (d) => d.status === DELIVERY.DELIVERED],
  ['disputed', 'Dispute open', (d) => d.status === DELIVERY.DISPUTED],
  ['ended', 'Ended', (d) => [DELIVERY.DECLINED, DELIVERY.CANCELLED, DELIVERY.REFUNDED].includes(d.status)],
]

export default function History({ state, profile }) {
  const [filter, setFilter] = useState('all')
  const isSender = profile.role === 'sender'
  const { shipments, journeys, deliveries, ratings } = state

  // The person's own parcels (sender) or trips (carrier), and their deliveries.
  const mineShipments = shipments.filter((s) => isSenderOf(profile, s))
  const mineJourneys = journeys.filter((j) => isCarrierOf(profile, j))
  const mineIds = new Set((isSender ? mineShipments : mineJourneys).map((x) => x.id))
  const mine = [...deliveries].reverse() // newest first
    .filter((d) => mineIds.has(isSender ? d.shipmentId : d.journeyId))
    .map((d) => ({
      d,
      s: shipments.find((x) => x.id === d.shipmentId),
      j: journeys.find((x) => x.id === d.journeyId),
    }))
    .filter(({ s, j }) => s && j)
  const test = FILTERS.find(([key]) => key === filter)[2]
  const shown = mine.filter(({ d }) => test(d))
  const delivered = mine.filter(({ d }) => d.status === DELIVERY.DELIVERED)
  const money = delivered.reduce((sum, { d }) => sum + d.price, 0)
  const saved = delivered.reduce((sum, { d, s }) => sum + Math.max(0, courierFee(s.origin, s.destination) - d.price), 0)
  const kg = delivered.reduce((sum, { s }) => sum + s.weightKg, 0)
  const myRating = ratingReceived(profile, state)
  // Parcels that have no delivery under way or done yet.
  const busy = new Set(deliveries
    .filter((d) => ![DELIVERY.DECLINED, DELIVERY.CANCELLED].includes(d.status))
    .map((d) => d.shipmentId))
  const waiting = mineShipments.filter((s) => !busy.has(s.id) && [STATUS.FOUND, STATUS.RETRYING, STATUS.FLAGGED].includes(s.status))

  return (
    <div>
      <PageHeader title="History">
        {isSender
          ? `Every parcel ${profile.name} has sent, what it cost and how carriers rated the handover.`
          : `Every parcel ${profile.name} has carried, what it earned and how senders rated the trip.`}
      </PageHeader>

      <div className="grid grid-cols-2 gap-x-4 border-y border-line lg:grid-cols-4" data-testid="history-totals">
        {isSender ? (
          <>
            <Total label="Parcels sent" value={formatCount(mineShipments.length)} testId="total-count"
              note={`${formatCount(delivered.length)} delivered so far.`} />
            <Total label="Paid to carriers" value={formatPKR(money)} testId="total-money"
              note="Only for delivered parcels." />
            <Total label="Saved" value={delivered.length ? formatPKR(saved) : '—'} testId="total-saved"
              note={`Against our courier estimate for each route.`} />
          </>
        ) : (
          <>
            <Total label="Trips posted" value={formatCount(mineJourneys.length)} testId="total-count"
              note={`${formatCount(delivered.length)} ${delivered.length === 1 ? 'parcel' : 'parcels'} delivered.`} />
            <Total label="Earned" value={formatPKR(money)} testId="total-money"
              note="Released after each delivery code." />
            <Total label="Carried" value={`${formatCount(kg)} kg`} testId="total-kg"
              note="On trips that were happening anyway." />
          </>
        )}
        <div className="py-3 pr-3 lg:border-l lg:border-line lg:pl-5">
          <p className="text-sm font-bold text-muted">Your rating</p>
          <p className="font-display text-3xl font-bold tracking-tight tabular-nums" data-testid="total-rating">
            {myRating.count ? myRating.average : '—'}
          </p>
          <p className="text-sm text-muted max-sm:hidden">
            {myRating.count
              ? `From ${formatCount(myRating.count)} ${isSender ? (myRating.count === 1 ? 'carrier' : 'carriers') : (myRating.count === 1 ? 'sender' : 'senders')}.`
              : `No ratings yet. ${isSender ? 'Carriers' : 'Senders'} rate you after a delivery.`}
          </p>
        </div>
      </div>

      {waiting.length > 0 && (
        <p className="mt-6 rounded-surface bg-sunk px-4 py-3">
          {waiting.length === 1 ? 'One parcel is' : `${formatCount(waiting.length)} parcels are`} still
          waiting for a carrier.{' '}
          <a href={`#/matches/${waiting[waiting.length - 1].id}`} className="font-bold text-brand-ink underline underline-offset-2">
            See matches
          </a>
        </p>
      )}

      <section className="mt-8" data-testid="history-list">
        <h2 className="text-2xl font-bold">{isSender ? 'Your deliveries' : 'Parcels you carried'}</h2>
        {mine.length === 0 ? (
          <div className="mt-3">
            <p className="text-muted">
              {isSender ? 'No deliveries yet. Post a parcel and request a carrier to start one.'
                : 'No deliveries yet. Post a trip, and senders on your route can request you.'}
            </p>
            <a href={isSender ? '#/sender' : '#/carrier'} className="btn btn-primary mt-4">
              {isSender ? 'Send a parcel' : 'Post a trip'}
            </a>
          </div>
        ) : (
          <>
            {/* Find a delivery without opening each one: filter by outcome */}
            <div role="group" aria-label="Show deliveries" className="mt-3 flex flex-wrap gap-2">
              {FILTERS.map(([key, label, test]) => {
                const count = mine.filter(({ d }) => test(d)).length
                return (
                  <button key={key} type="button" aria-pressed={filter === key} data-testid={`filter-${key}`}
                    onClick={() => setFilter(key)}
                    className={`min-h-11 rounded-control border px-3 font-bold ${filter === key ? 'border-brand-ink bg-brand-ink text-surface' : 'border-line text-ink'}`}>
                    {label} ({formatCount(count)})
                  </button>
                )
              })}
            </div>
            {shown.length === 0 ? (
              <p className="mt-4 text-muted">No deliveries in this group.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {shown.map(({ d, s, j }) => {
                  const other = isSender ? j.carrierName : (hidesSenderName(profile, d) ? SENDER_HIDDEN : s.senderName)
                  const given = ratingBy(ratings, d.id, profile.role)
                  const canRate = d.status === DELIVERY.DELIVERED && !given
                  return (
                    <li key={d.id}>
                      <a href={`#/delivery/${d.id}`} className="block py-3 text-ink no-underline hover:bg-sunk active:bg-sunk sm:px-2"
                        data-testid="history-item">
                        {/* One row: route and date on the left, price and outcome on the right */}
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <RouteCodes origin={s.origin} destination={s.destination} size="sm" />
                          <StatusBadge status={d.status} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <p className="text-sm text-muted">
                            {formatShort(d.deliveredAt || d.createdAt)}, {s.weightKg} kg, {isSender ? 'carried by' : 'from'} {isolate(other)}
                          </p>
                          <span className="font-display text-xl font-bold tabular-nums">{formatPKR(d.price)}</span>
                        </div>
                        {given && (
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                            <span className="text-muted">You rated {isolate(other)}</span>
                            <StarRow stars={given.stars} />
                          </p>
                        )}
                        {canRate && (
                          <p className="mt-1 text-sm font-bold text-brand-ink underline underline-offset-2" data-testid="rate-now">
                            Rate {isolate(other)}
                          </p>
                        )}
                      </a>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  )
}
