// RaastaShare "relay": a small Supabase Edge Function that passes records and
// AI questions on to Make.com, so the Make.com webhook addresses stay secret.
// They live only in this function's secrets (MAKE_RECORDS_URL, MAKE_AI_URL)
// and are never in the website. Plain JavaScript (Deno runs it as it is).
//
// Supabase checks the caller's sign-in before this code runs (the default
// "verify JWT" setting), so only signed-in RaastaShare people can use it.
//
// Two kinds of request, both POST with a JSON body:
//   { "kind": "record", "row": { event, sentAt, shipmentId, ... , emailText } }
//   { "kind": "ai", "description": "a box of books" }

// Keep in step with SHEET_COLUMNS in src/lib/webhook.js (plus emailText).
const COLUMNS = [
  'event', 'sentAt', 'shipmentId', 'deliveryId', 'journeyId', 'senderName',
  'carrierName', 'origin', 'destination', 'weightKg', 'itemType', 'deadline',
  'departure', 'vehicleType', 'spareKg', 'price', 'status', 'escrow',
  'eligibleCarriers', 'matchingMs', 'deliveredAt',
  'aiDescription', 'aiReason', 'aiSource', 'emailText',
]
const EVENTS = ['shipment', 'journey', 'match', 'delivery', 'dispute', 'ai_check']
const MAX_DESCRIPTION = 200
const MAX_FIELD = 400

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status, body, type = 'application/json') {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': type },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'POST only' })

  let body
  try {
    body = await request.json()
  } catch {
    return reply(400, { error: 'Send JSON' })
  }

  if (body.kind === 'ai') {
    const aiUrl = Deno.env.get('MAKE_AI_URL')
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    if (!aiUrl) return reply(503, { error: 'AI check is not set up' })
    if (description === '' || description.length > MAX_DESCRIPTION) {
      return reply(400, { error: `Description must be 1 to ${MAX_DESCRIPTION} characters` })
    }
    // Same plain web form the app always sent (one field, "description").
    const upstream = await fetch(aiUrl, {
      method: 'POST',
      body: new URLSearchParams({ description }),
    })
    return reply(upstream.status, await upstream.text(), 'text/plain')
  }

  if (body.kind === 'record') {
    const recordsUrl = Deno.env.get('MAKE_RECORDS_URL')
    const incoming = body.row && typeof body.row === 'object' ? body.row : null
    if (!recordsUrl) return reply(503, { error: 'Records are not set up' })
    if (!incoming || !EVENTS.includes(incoming.event)) return reply(400, { error: 'Unknown event' })
    // Only the known columns, as short text, whatever else was sent.
    const row = {}
    for (const column of COLUMNS) row[column] = String(incoming[column] ?? '').slice(0, MAX_FIELD)
    const upstream = await fetch(recordsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(row),
    })
    return reply(upstream.ok ? 200 : 502, { ok: upstream.ok })
  }

  return reply(400, { error: 'Unknown kind' })
})
