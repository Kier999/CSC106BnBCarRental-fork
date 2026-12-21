import { requireSupabase } from '../supabase'

let navigationCredentials = null

export function prepareLicenseNavigation(reference, passcode) {
  navigationCredentials = { reference: reference.trim(), passcode: passcode.trim() }
}

export function takeLicenseCredentials() {
  const credentials = navigationCredentials
  navigationCredentials = null
  return credentials
}

export async function getDriverLicenseContext(reference, passcode) {
  const { data, error } = await requireSupabase().rpc('get_driver_license_context', {
    p_reference: reference.trim().toUpperCase(),
    p_passcode: passcode.trim(),
  })
  if (error) throw error
  return Array.isArray(data) ? data[0] ?? null : data ?? null
}

export function canSubmitLicense(context) {
  return !!context && context.booking_status === 'Pending' &&
    !['Submitted', 'Verified'].includes(context.verification_status)
}

export async function submitDriverLicense({ reference, passcode, proof }) {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Database connection is not configured.')

  const body = new FormData()
  body.append('reference', reference.trim().toUpperCase())
  body.append('passcode', passcode.trim())
  body.append('proof', proof, proof.name)

  let response
  try {
    response = await fetch(url.replace(/\/$/, '') + '/functions/v1/submit-driver-license', {
      method: 'POST',
      headers: { apikey: key },
      credentials: 'omit',
      body,
    })
  } catch {
    throw new Error('Unable to reach the license upload service. Check your connection or contact BnB. Check license status before retrying.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(result?.error || result?.message || 'Unable to upload the document. Check its status before retrying.')
  }
  if (result?.verification_status !== 'Submitted') {
    throw new Error('Document submission could not be confirmed. Check its status before trying again.')
  }
  return result
}
