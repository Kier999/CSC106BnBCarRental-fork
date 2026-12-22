import { requireSupabase } from '../supabase'

const BUCKETS = ['driver-licenses', 'payment-proofs']

export async function deleteTerminalBookings(ids) {
  const { data, error } = await requireSupabase().rpc('admin_delete_terminal_bookings', {
    p_booking_ids: ids,
  })
  if (error) throw error
  if (Number(data) !== ids.length) throw new Error('Unexpected deletion result. Refresh the records before retrying.')
  return Number(data)
}

export async function listQueuedProofs() {
  const { data, error } = await requireSupabase().rpc('get_admin_booking_proof_cleanup')
  if (error) throw error
  return data ?? []
}

export async function cleanQueuedProofs() {
  const supabase = requireSupabase()
  const files = await listQueuedProofs()
  // Process one bounded batch; the UI exposes a retry for remaining items.
  let failure = false
  for (const bucket of BUCKETS) {
    const paths = files.filter(file => file.bucket_id === bucket).map(file => file.object_name)
    if (!paths.length) continue
    try {
      const { error } = await supabase.storage.from(bucket).remove(paths)
      if (error) failure = true
    } catch {
      failure = true
    }
    // The server only acknowledges paths that are no longer in Storage.
    try {
      const { error } = await supabase.rpc('admin_finish_booking_proof_cleanup', {
        p_bucket_id: bucket, p_object_names: paths,
      })
      if (error) failure = true
    } catch {
      failure = true
    }
  }
  const remaining = (await listQueuedProofs()).length
  return { remaining, failure }
}
