// Dev-only switch for the break-ui test: Demo data / Worst case / Empty / One.
// The choice lives in the address bar (?data=…), so a reload keeps it.
// Plain chrome, not part of the design under test. Never shipped: Home only
// renders it when import.meta.env.DEV. Closed by default under "Demo controls"
// so it does not cover the page while you read it.
const STATES = [['', 'Demo data'], ['worst', 'Worst case'], ['empty', 'Empty'], ['one', 'One route']]

export default function DataToggle({ current }) {
  return (
    <details style={{
      position: 'fixed', left: 8, bottom: 'calc(5rem + env(safe-area-inset-bottom))', zIndex: 50,
      padding: '4px 8px', borderRadius: 12, background: '#e5e5e5', color: '#111',
      font: '12px system-ui, sans-serif', boxShadow: '0 1px 3px rgb(0 0 0 / 0.2)',
    }}>
      <summary style={{ cursor: 'pointer' }}>Demo controls</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
        {STATES.map(([value, label]) => (
          <a key={label} href={`${value ? `?data=${value}` : '?'}${window.location.hash}`}
            style={{
              padding: '6px 10px', borderRadius: 999, color: '#111', textDecoration: 'none', whiteSpace: 'nowrap',
              background: (current || '') === value ? '#fff' : 'transparent',
            }}>
            {label}
          </a>
        ))}
      </div>
    </details>
  )
}
