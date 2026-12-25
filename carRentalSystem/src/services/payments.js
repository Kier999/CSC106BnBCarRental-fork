import { requireSupabase } from '../supabase'
import { getBookingPricing } from './rentals'

// Transfer credentials between routes in memory. The payment view can also recover
// the latest verified credentials from tab-scoped sessionStorage after a refresh.
let pendingPaymentCredentials = null

export function preparePaymentNavigation(reference, passcode) {
  pendingPaymentCredentials = { reference: reference.trim(), passcode: passcode.trim() }
}

export function takePaymentCredentials() {
  const credentials = pendingPaymentCredentials
  pendingPaymentCredentials = null
  return credentials
}

export async function getPaymentContext(reference, passcode) {
  const { data, error } = await requireSupabase().rpc('get_gcash_payment_context', {
    p_reference: reference.trim().toUpperCase(),
    p_passcode: passcode.trim(),
  })
  if (error) throw error
  const context = Array.isArray(data) ? data[0] ?? null : data ?? null
  if (!context) return null
  const pricing = await getBookingPricing(reference, passcode)
  if (pricing && (Number(pricing.rental_total) !== Number(context.rental_total) ||
      !Number.isFinite(Number(pricing.required_downpayment)) ||
      Number(pricing.required_downpayment) <= 0)) {
    throw new Error('The saved payment amount could not be verified. Contact the administrator.')
  }
  return { ...context, pricing_snapshot: pricing }
}

export function canSubmitPayment(context, now = Date.now()) {
  return !!context &&
    context.booking_status === 'Approved' &&
    !!context.payment_deadline &&
    new Date(context.payment_deadline).getTime() > now &&
    context.rental_total != null &&
    Number(context.rental_total) > 0 &&
    !['Submitted', 'Verified'].includes(context.payment_status)
}

export function paymentDeadlineLabel(value) {
  return value
    ? new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila' }) + ' (PHT)'
    : '—'
}

export async function submitGcashPayment({ reference, passcode, amount, transactionReference, proof }) {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Database connection is not configured.')

  const body = new FormData()
  body.append('reference', reference.trim().toUpperCase())
  body.append('passcode', passcode.trim())
  body.append('amount', String(amount).trim())
  body.append('transaction_reference', transactionReference.trim())
  body.append('proof', proof, proof.name)

  // The browser sets the multipart boundary. Only the publishable key is sent.
  let response
  try {
    response = await fetch(url.replace(/\/$/, '') + '/functions/v1/submit-gcash-payment', {
      method: 'POST',
      headers: { apikey: key },
      credentials: 'omit',
      body,
    })
  } catch {
    throw new Error('Unable to reach the payment upload service. Check your connection or contact BnB. Check payment status before retrying.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(result?.error || result?.message || 'Unable to submit the receipt. Check booking status before retrying.')
  }
  if (result?.payment_status !== 'Submitted') {
    throw new Error('Payment result could not be confirmed. Check booking status before retrying.')
  }
  return result
}
