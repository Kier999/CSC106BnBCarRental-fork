// Keep only the most recent booking's credentials in this browser tab.
// sessionStorage survives reloads and navigation, but is not long-term storage.
const STORAGE_KEY = 'bnb.savedBookingCredentials.v1'

function normalize(reference, passcode) {
  if (typeof reference !== 'string' || typeof passcode !== 'string') return null
  const normalized = { reference: reference.trim().toUpperCase(), passcode: passcode.trim() }
  return normalized.reference && normalized.passcode ? normalized : null
}

export function readSavedBooking() {
  try {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(STORAGE_KEY))
    return normalize(saved?.reference, saved?.passcode)
  } catch {
    return null
  }
}

export function saveBookingCredentials(reference, passcode) {
  const credentials = normalize(reference, passcode)
  if (!credentials) return false
  try {
    globalThis.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(credentials))
    return true
  } catch {
    return false
  }
}

export function forgetSavedBooking() {
  try {
    globalThis.sessionStorage.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
