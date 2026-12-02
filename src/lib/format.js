// Small helpers that turn raw values into text people can read.

// 1500 -> "PKR 1,500"
// A count with thousands separators ("1,507"), the same style as prices.
export function formatCount(n) {
  return Math.round(n).toLocaleString('en-PK')
}

// Road time in plain words: "about 30 minutes", "about 4.5 hours". The times
// are approximate (see tripHours in constants.js). Unknown (a pair missing
// from the table gives 0) means no time is shown at all.
export function roadTime(hours) {
  if (!(hours > 0)) return null
  return hours < 1 ? `about ${Math.round(hours * 60)} minutes` : `about ${hours} hours`
}

export function formatPKR(amount) {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`
}

// "2026-11-11T18:00" -> "Wed, 11 Nov, 6:00 pm"
export function formatDateTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

// Date object -> "2026-11-11T18:00" (the format <input type="datetime-local"> uses)
export function toInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// A departure or deadline ("2026-11-11T18:00", no time zone) -> the moment
// it means, read as Pakistan time, the same way the server reads it
// (pk_time in database/03-codes-and-timers.sql). Without this, a phone set
// to another time zone would disagree with the server about what has passed.
export function pkTime(value) {
  return new Date(`${String(value).slice(0, 16)}:00+05:00`).getTime()
}

// Today's date in Pakistan (a Date at midnight; only the calendar day counts).
// The app reads departures and deadlines as Pakistan time (pkTime), so
// "today" and "tomorrow" must be Pakistan's too, whatever the phone's zone.
export function pakistanToday(now = new Date()) {
  const [y, m, d] = toPakistanTime(now).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

// A date some days from today (in Pakistan) at a fixed hour, e.g. dayAt(1, 18) = tomorrow 6 pm.
export function dayAt(daysFromToday, hour, minute = 0) {
  const d = pakistanToday()
  d.setDate(d.getDate() + daysFromToday)
  d.setHours(hour, minute, 0, 0)
  return toInputValue(d)
}

// Make a short unique id such as "s-m3x9k2ab". The prefix says what it is.
export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

// A moment in time -> Pakistan time as text, e.g. "2026-11-11 12:34:58".
// Used for the Google Sheets log so the times match the clock in Pakistan,
// whatever time zone the visitor's device is set to.
// (The 'sv-SE' style is used only because it writes dates as YYYY-MM-DD.)
export function toPakistanTime(value) {
  return new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Karachi' })
}

// A day only, e.g. "Sat 28 Nov" (or "28 Nov" without the weekday). Short
// enough for a picker on a phone.
export function formatDay(value, weekday = true) {
  return new Date(value).toLocaleDateString('en-GB',
    weekday ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })
}

// Picker labels that stay short on a phone: "ISB to LHE, 5 kg, 27 Nov" (city
// codes, so even a 199.5 kg parcel fits on a 320px screen).
// Only when two items would read the same is the time added, to tell them apart.
// items: [{ id, base, at }] -> Map of id to label.
export function pickerLabels(items) {
  const short = (item) => `${item.base}, ${formatDay(item.at, false)}`
  const count = {}
  items.forEach((item) => { count[short(item)] = (count[short(item)] || 0) + 1 })
  return new Map(items.map((item) => [item.id,
    count[short(item)] > 1 ? `${short(item)}, ${formatShort(item.at).split(', ')[1]}` : short(item)]))
}

// A short date and time for picker lists, e.g. "17 Nov, 2:23 pm".
export function formatShort(value) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

// A person's name inside a sentence. The invisible marks around it keep a
// right-to-left name (e.g. Urdu) from pulling the full stop or nearby words
// to the wrong side. They change nothing for English names.
export function isolate(name) {
  return `\u2068${name}\u2069`
}

// A name for a button. Short names are used as they are ("Request Bilal
// Ahmed"). A long one would wrap the button onto three lines on a phone, so
// the button names the role instead ("Request this carrier"); the full name
// is always shown right next to the button.
const MAX_BUTTON_NAME = 20
export function buttonName(name, role) {
  return name.length <= MAX_BUTTON_NAME ? name : role
}

// How a carrier travels, inside a sentence: "carried by Bilal Ahmed by car".
// The vehicle names on their own ("Bus traveller (luggage)") already have
// brackets, which read badly inside more brackets.
const TRAVEL = {
  'Car': 'by car',
  'Motorbike': 'by motorbike',
  'Van / Pickup': 'by van or pickup',
  'Bus traveller (luggage)': 'by bus, as luggage',
}
export const travelBy = (vehicleType) => TRAVEL[vehicleType] || `by ${vehicleType.toLowerCase()}`

// The same vehicles in other places of a sentence. The saved values
// ("Car", "Bus traveller (luggage)") never change; only what is shown does.
// - vehicleLabel: on its own or starting a line ("Bus, as luggage, 12 kg spare")
// - vehicleSubject: starting a sentence ("A car can take up to …")
// - onVehicle: after an item ("Bulky item is not allowed on a car")
const LABEL = { 'Van / Pickup': 'Van or pickup', 'Bus traveller (luggage)': 'Bus, as luggage' }
const SUBJECT = { 'Car': 'A car', 'Motorbike': 'A motorbike', 'Van / Pickup': 'A van or pickup', 'Bus traveller (luggage)': 'Bus luggage' }
const ON = { 'Car': 'on a car', 'Motorbike': 'on a motorbike', 'Van / Pickup': 'in a van or pickup', 'Bus traveller (luggage)': 'as bus luggage' }
export const vehicleLabel = (vehicleType) => LABEL[vehicleType] || vehicleType
export const vehicleSubject = (vehicleType) => SUBJECT[vehicleType] || `A ${vehicleType.toLowerCase()}`
export const onVehicle = (vehicleType) => ON[vehicleType] || `on a ${vehicleType.toLowerCase()}`

// Idea 45: when the next trip leaves, short enough for a chip on the Home
// map: "Today 9 PM", "Tomorrow 8:30 AM", "Fri 7 AM". The departure is
// Pakistan time ("2026-12-03T08:00"), and so is "today". "short" names
// tomorrow by its weekday ("Thu 7 AM") where a chip has little room.
export function nextTripLabel(departure, now = new Date(), short = false) {
  const [date, time] = String(departure).slice(0, 16).split('T')
  const [y, m, d] = date.split('-').map(Number)
  const days = Math.round((new Date(y, m - 1, d) - pakistanToday(now)) / 86400000)
  const [hh, mm] = time.split(':').map(Number)
  const clock = `${hh % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${hh < 12 ? 'AM' : 'PM'}`
  const day = days === 0 ? 'Today' : days === 1 && !short ? 'Tomorrow'
    : new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short' })
  return `${day} ${clock}`
}

// Idea 45: the earliest open trip leaving each city, as { city: departure }.
// "trips" must already be only the open ones (isAvailable).
export function nextTrips(trips) {
  const next = {}
  for (const trip of trips) {
    if (!next[trip.origin] || trip.departure < next[trip.origin]) next[trip.origin] = trip.departure
  }
  return next
}
