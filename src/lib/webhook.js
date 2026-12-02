// Sends records to the Make.com webhook, which adds them to Google Sheets
// and sends the email alerts. If no webhook URL is set, the app still works:
// the record is simply kept on this device and noted in the sync log.

import { toPakistanTime } from './format.js'
import { relayRequest, serverEnabled } from './server.js'

const LOG_KEY = 'raastashare-sync-log-v1'

// With the shared backend on, records go through the server's "relay" function
// and no address is in the website. VITE_WEBHOOK_URL is only for trying the app
// on your own computer (.env.local); the live site is built without it.
const WEBHOOK_URL = (import.meta.env?.VITE_WEBHOOK_URL || '').trim() // ?. : also loads in the unit tests (Node)

// Every record sends ALL of these columns, in this order, so Make.com learns
// the full list from the first sample and Google Sheets columns line up.
// Columns that do not apply to an event are sent as empty text.
export const SHEET_COLUMNS = [
  'event', 'sentAt', 'shipmentId', 'deliveryId', 'journeyId', 'senderName',
  'carrierName', 'origin', 'destination', 'weightKg', 'itemType', 'deadline',
  'departure', 'vehicleType', 'spareKg', 'price', 'status', 'escrow',
  'eligibleCarriers', 'matchingMs', 'deliveredAt',
  // Added for the AI parcel check. New columns go at the END so the
  // existing 21 keep their order in the Google Sheet.
  'aiDescription', 'aiReason', 'aiSource',
]

// Turn one record into a row with every column filled in (blank if missing).
export function toSheetRow(event, record) {
  const full = { event, ...record, sentAt: toPakistanTime(new Date()) }
  // Times go to the Sheet in Pakistan time, not UTC.
  if (full.deliveredAt) full.deliveredAt = toPakistanTime(full.deliveredAt)
  const row = {}
  for (const column of SHEET_COLUMNS) row[column] = full[column] ?? ''
  return row
}

// The sentence for the "new match" email, written in full here so the
// Make.com Gmail module only inserts one field (emailText). It is sent with
// every record (empty for other events) but is not a Google Sheets column.
export function matchEmailText(event, record) {
  if (event !== 'match') return ''
  return `${record.senderName}'s ${record.weightKg} kg parcel from ${record.origin} to ` +
    `${record.destination} will be carried by ${record.carrierName}. ` +
    `PKR ${record.price} is now held in escrow until delivery is confirmed.`
}

export function isWebhookConfigured() {
  return serverEnabled || WEBHOOK_URL !== ''
}

// The sync log is a simple list kept in localStorage, newest entry first.
export function readSyncLog() {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY)) || []
  } catch {
    return []
  }
}

export function clearSyncLog() {
  try { localStorage.removeItem(LOG_KEY) } catch { /* storage blocked */ }
}

// A note in the sync log for something that happened only on this device
// (it is not sent to Make.com, so the Google Sheet columns stay the same).
export function noteInSyncLog(event, summary) {
  addToSyncLog(event, summary, 'Recorded on this device only')
}

function addToSyncLog(event, summary, result) {
  const entry = { time: new Date().toISOString(), event, summary, result }
  const log = [entry, ...readSyncLog()].slice(0, 50) // keep the latest 50
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log))
  } catch {
    // Storage full or blocked: the log is only a record, so carry on.
  }
}

// event   = 'shipment' | 'journey' | 'match' | 'delivery' | 'dispute' | 'ai_check'
// record  = a flat object; each property becomes a column in Google Sheets
// summary = short text for the sync log
export async function sendToWebhook(event, record, summary) {
  if (!isWebhookConfigured()) {
    addToSyncLog(event, summary, 'Saved on this device (no webhook URL set)')
    return
  }
  try {
    const row = { ...toSheetRow(event, record), emailText: matchEmailText(event, record) }
    let response
    if (serverEnabled) {
      response = await relayRequest({ kind: 'record', row })
    } else {
      response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row),
      })
    }
    if (!response || !response.ok) throw new Error('not accepted')
    addToSyncLog(event, summary, 'Sent to Make.com')
  } catch {
    // Offline or the URL is wrong: the app carries on with its local copy.
    addToSyncLog(event, summary, 'Could not reach Make.com (saved on this device)')
  }
}
