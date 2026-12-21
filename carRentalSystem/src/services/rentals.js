import { requireSupabase } from '../supabase'

export function formatRate(amount) {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(Number(amount))
}

export function formatDate(date) {
  return date
    ? new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', {
        month: 'short', day: 'numeric', year: 'numeric',
      })
    : '—'
}

function normalizeVehicle(row) {
  return {
    id: row.vehicle_id,
    name: row.name,
    type: row.vehicle_type,
    dailyRate: Number(row.rental_rate),
    description: row.description,
  }
}

export async function listVehicles() {
  const { data, error } = await requireSupabase()
    .from('vehicles')
    .select('vehicle_id,name,vehicle_type,rental_rate,description')
    .eq('is_active', true)
    .order('name')
  if (error) throw error
  return (data ?? []).map(normalizeVehicle)
}

export async function findAvailableVehicles(pickup, returnDate) {
  const { data, error } = await requireSupabase().rpc('get_available_vehicles', {
    p_start_date: pickup,
    p_end_date: returnDate,
  })
  if (error) throw error
  return (data ?? []).map(normalizeVehicle)
}

export async function calculateQuote(vehicleId, pickup, returnDate, destinations) {
  const { data, error } = await requireSupabase().rpc('calculate_rental_quote', {
    p_vehicle_id: vehicleId, p_start_date: pickup, p_end_date: returnDate,
    p_destinations: destinations,
  })
  if (error) throw error
  if (!data || !Array.isArray(data.daily_breakdown) || !Number.isFinite(Number(data.rental_total))) {
    throw new Error('Rental price could not be calculated. Please try again.')
  }
  return data
}

export async function getBookingPricing(reference, passcode) {
  const { data, error } = await requireSupabase().rpc('get_booking_pricing', {
    p_reference: reference.trim().toUpperCase(), p_passcode: passcode.trim(),
  })
  if (error) throw error
  return data ?? null
}

export async function requestBooking(vehicleId, pickup, returnDate, renter, destinations, expectedTotal) {
  const { data, error } = await requireSupabase().rpc('submit_priced_booking', {
    p_vehicle_id: vehicleId,
    p_start_date: pickup,
    p_end_date: returnDate,
    p_full_name: renter.name.trim(),
    p_phone: renter.phone.trim(),
    p_email: renter.email.trim() || null,
    p_destinations: destinations,
    p_expected_total: expectedTotal,
  })
  if (error) throw error
  const result = Array.isArray(data) ? data[0] : data
  if (!result?.booking_reference || !result?.booking_passcode) {
    throw new Error('The database did not return booking credentials. Check bookings in Supabase before submitting again.')
  }
  return result
}

export async function trackBooking(reference, passcode) {
  const { data, error } = await requireSupabase().rpc('track_booking_with_timestamp', {
    p_reference: reference.trim().toUpperCase(),
    p_passcode: passcode.trim(),
  })
  if (error) throw error
  return Array.isArray(data) ? data[0] ?? null : data ?? null
}
