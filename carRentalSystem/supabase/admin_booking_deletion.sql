-- Install in Supabase SQL Editor before deploying the frontend patch.
-- No existing bookings are deleted by installing this migration.
-- Only authenticated administrators may delete up to 50 Rejected/Expired
-- bookings. Submitted/Verified payments block deletion.
-- Proofs are queued in the same transaction; Storage API removes the files.
BEGIN;

CREATE TABLE IF NOT EXISTS public.booking_proof_cleanup (
    bucket_id text NOT NULL CHECK (bucket_id IN ('driver-licenses', 'payment-proofs')),
    object_name text NOT NULL CHECK (object_name <> ''),
    queued_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (bucket_id, object_name)
);
ALTER TABLE public.booking_proof_cleanup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_proof_cleanup FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_terminal_bookings(p_booking_ids bigint[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_license_paths text[];
    v_payment_paths text[];
    v_count integer;
    v_deleted integer;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
    END IF;

    IF p_booking_ids IS NULL OR cardinality(p_booking_ids) NOT BETWEEN 1 AND 50
       OR EXISTS (SELECT 1 FROM unnest(p_booking_ids) AS i(id) WHERE i.id IS NULL OR i.id <= 0)
       OR cardinality(p_booking_ids) <> (SELECT count(DISTINCT i.id) FROM unnest(p_booking_ids) AS i(id)) THEN
        RAISE EXCEPTION 'Select between 1 and 50 distinct bookings';
    END IF;

    -- Lock bookings in a consistent order; review and submission RPCs also
    -- lock the booking before changing its status/evidence.
    PERFORM b.booking_id FROM public.bookings b
        WHERE b.booking_id = ANY(p_booking_ids)
        ORDER BY b.booking_id FOR UPDATE;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> cardinality(p_booking_ids) THEN
        RAISE EXCEPTION 'Some selected bookings no longer exist. Refresh the list';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.booking_id = ANY(p_booking_ids)
          AND (b.booking_status IS NULL OR b.booking_status::text NOT IN ('Rejected', 'Expired'))
    ) THEN
        RAISE EXCEPTION 'Only Rejected or Expired bookings may be deleted';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.payments p
        WHERE p.booking_id = ANY(p_booking_ids)
          AND (p.payment_status IS NULL OR p.payment_status::text <> 'Rejected')
    ) THEN
        RAISE EXCEPTION 'A selected booking has payment evidence that is not rejected. Resolve it before deletion';
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT d.proof_path::text FROM public.driver_license_submissions d
        WHERE d.booking_id = ANY(p_booking_ids) AND d.proof_path IS NOT NULL AND d.proof_path <> ''
    ) INTO v_license_paths;
    SELECT ARRAY(
        SELECT DISTINCT p.proof_path::text FROM public.payments p
        WHERE p.booking_id = ANY(p_booking_ids) AND p.proof_path IS NOT NULL AND p.proof_path <> ''
    ) INTO v_payment_paths;

    DELETE FROM public.driver_license_submissions WHERE booking_id = ANY(p_booking_ids);
    DELETE FROM public.payments WHERE booking_id = ANY(p_booking_ids);
    DELETE FROM public.customer_details WHERE booking_id = ANY(p_booking_ids);
    DELETE FROM public.bookings WHERE booking_id = ANY(p_booking_ids);
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    IF v_deleted <> v_count THEN
        RAISE EXCEPTION 'Booking deletion did not complete';
    END IF;

    -- Never queue a file still referenced by another booking.
    INSERT INTO public.booking_proof_cleanup (bucket_id, object_name)
    SELECT 'driver-licenses', x.path FROM unnest(v_license_paths) AS x(path)
    WHERE NOT EXISTS (SELECT 1 FROM public.driver_license_submissions d WHERE d.proof_path = x.path)
    ON CONFLICT (bucket_id, object_name) DO NOTHING;
    INSERT INTO public.booking_proof_cleanup (bucket_id, object_name)
    SELECT 'payment-proofs', x.path FROM unnest(v_payment_paths) AS x(path)
    WHERE NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.proof_path = x.path)
    ON CONFLICT (bucket_id, object_name) DO NOTHING;

    RETURN v_deleted;
END;
$$;

-- This narrow helper is used by the Storage DELETE policy. It only allows
-- administrators to delete an explicitly queued file with no live reference.
CREATE OR REPLACE FUNCTION public.can_delete_queued_booking_proof(p_bucket_id text, p_object_name text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT auth.uid() IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.booking_proof_cleanup q
            WHERE q.bucket_id = p_bucket_id AND q.object_name = p_object_name
        )
        AND CASE p_bucket_id
            WHEN 'driver-licenses' THEN NOT EXISTS (
                SELECT 1 FROM public.driver_license_submissions d WHERE d.proof_path = p_object_name
            )
            WHEN 'payment-proofs' THEN NOT EXISTS (
                SELECT 1 FROM public.payments p WHERE p.proof_path = p_object_name
            )
            ELSE false
        END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_booking_proof_cleanup()
RETURNS TABLE (bucket_id text, object_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
        SELECT q.bucket_id, q.object_name FROM public.booking_proof_cleanup q
        WHERE public.can_delete_queued_booking_proof(q.bucket_id, q.object_name)
        ORDER BY q.queued_at, q.bucket_id, q.object_name
        LIMIT 100;
END;
$$;

-- Acknowledge only after the Storage API has removed the metadata (or the
-- object is already absent). Interrupted cleanup remains retryable.
CREATE OR REPLACE FUNCTION public.admin_finish_booking_proof_cleanup(p_bucket_id text, p_object_names text[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_count integer;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
    END IF;
    IF p_bucket_id IS NULL OR p_bucket_id NOT IN ('driver-licenses', 'payment-proofs')
       OR p_object_names IS NULL OR cardinality(p_object_names) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Invalid cleanup batch';
    END IF;
    DELETE FROM public.booking_proof_cleanup q
    WHERE q.bucket_id = p_bucket_id AND q.object_name = ANY(p_object_names)
      AND NOT EXISTS (
          SELECT 1 FROM storage.objects s WHERE s.bucket_id = q.bucket_id AND s.name = q.object_name
      )
      AND public.can_delete_queued_booking_proof(q.bucket_id, q.object_name);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_terminal_bookings(bigint[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.can_delete_queued_booking_proof(text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_admin_booking_proof_cleanup() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_finish_booking_proof_cleanup(text,text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_terminal_bookings(bigint[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_delete_queued_booking_proof(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_booking_proof_cleanup() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_finish_booking_proof_cleanup(text,text[]) TO authenticated;

-- Existing admin SELECT policies are retained. No public or general file
-- deletion policy is added. Storage.remove() performs actual file deletion.
DROP POLICY IF EXISTS "Administrators delete queued booking proofs" ON storage.objects;
CREATE POLICY "Administrators delete queued booking proofs" ON storage.objects
    FOR DELETE TO authenticated
    USING (public.can_delete_queued_booking_proof(bucket_id, name));

COMMIT;

-- Read-only installation check; expected anon_access=false, admin_session_access=true.
SELECT p.proname AS function_name,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_access,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS admin_session_access
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN (
    'admin_delete_terminal_bookings', 'can_delete_queued_booking_proof',
    'get_admin_booking_proof_cleanup', 'admin_finish_booking_proof_cleanup'
)
ORDER BY p.proname;
