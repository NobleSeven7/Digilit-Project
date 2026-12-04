import { useState } from 'react'

// Shown instead of a number the database could not give. Retry asks again.
// "what" names the thing, e.g. "Space left on trips".
export default function Unavailable({ what, onRetry, testId = 'summary-unavailable' }) {
  const [busy, setBusy] = useState(false)
  async function retry() {
    setBusy(true)
    try { await onRetry?.() } finally { setBusy(false) }
  }
  return (
    <div className="card" role="alert" data-testid={testId}>
      <p className="font-bold">{what} is unavailable right now.</p>
      <p className="mt-1 text-muted">
        The server did not answer, so we are not guessing. Nothing here depends on a
        number we cannot check until it comes back.
      </p>
      {onRetry && (
        <button type="button" className="btn btn-secondary mt-3" data-testid="retry-summary"
          onClick={retry} disabled={busy}>
          {busy ? 'Trying again…' : 'Try again'}
        </button>
      )}
    </div>
  )
}
