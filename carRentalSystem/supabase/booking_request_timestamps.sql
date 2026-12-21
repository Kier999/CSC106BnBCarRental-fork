-- Install in the Supabase SQL Editor before deploying the new frontend.
-- Reuses the existing protected booking RPCs. No records or policies are changed.
-- Older website versions can continue using the original functions.
BEGIN;

DO $check$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'bookings'
          AND column_name = 'created_at'
          AND data_type = 'timestamp with time zone'
    ) THEN
        RAISE EXCEPTION 'Expected public.bookings.created_at to be a timestamp with time zone. Check the column type before continuing.';
    END IF;
    IF to_regprocedure('public.track_booking(text,text)') IS NULL
        OR to_regprocedure('public.get_admin_bookings_priced()') IS NULL THEN
        RAISE EXCEPTION 'Existing booking tracking or priced admin RPC is missing.';
    END IF;
END;
$check$;

-- Only the booking already authenticated by its reference + passcode is returned.
CREATE OR REPLACE FUNCTION public.track_booking_with_timestamp(
    p_reference text, p_passcode text
)
RETURNS TABLE (
    booking_reference text,
    vehicle_name text,
    start_date date,
    end_date date,
    booking_status text,
    payment_deadline timestamptz,
    created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT t.booking_reference::text, t.vehicle_name::text, t.start_date, t.end_date,
           t.booking_status::text, t.payment_deadline, b.created_at
    FROM public.track_booking(p_reference, p_passcode) AS t
    JOIN public.bookings AS b ON b.reference = t.booking_reference;
$function$;

-- Keep the existing explicit admin authorization, then reuse the priced result set.
CREATE OR REPLACE FUNCTION public.get_admin_bookings_with_timestamp()
RETURNS TABLE (
    booking_id bigint,
    booking_reference text,
    customer_name text,
    vehicle_name text,
    start_date date,
    end_date date,
    booking_status text,
    payment_deadline timestamptz,
    pricing_snapshot jsonb,
    created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.admin_users AS a WHERE a.user_id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'Administrator access required';
    END IF;

    RETURN QUERY
    SELECT t.booking_id, t.booking_reference, t.customer_name, t.vehicle_name,
           t.start_date, t.end_date, t.booking_status, t.payment_deadline,
           t.pricing_snapshot, b.created_at
    FROM public.get_admin_bookings_priced() AS t
    JOIN public.bookings AS b ON b.booking_id = t.booking_id
    ORDER BY b.created_at DESC NULLS LAST, b.booking_id DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.track_booking_with_timestamp(text,text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_booking_with_timestamp(text,text)
    TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_admin_bookings_with_timestamp()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_bookings_with_timestamp()
    TO authenticated;

-- Fail the migration if the intended permission boundaries are not in place.
DO $permissions$
BEGIN
    IF has_function_privilege('anon','public.get_admin_bookings_with_timestamp()','EXECUTE')
        OR NOT has_function_privilege('authenticated','public.get_admin_bookings_with_timestamp()','EXECUTE')
        OR NOT has_function_privilege('anon','public.track_booking_with_timestamp(text,text)','EXECUTE') THEN
        RAISE EXCEPTION 'Unexpected booking timestamp RPC permissions';
    END IF;

    IF EXISTS (SELECT 1 FROM public.track_booking_with_timestamp('INVALID-BOOKING-REFERENCE','0000000000000000')) THEN
        RAISE EXCEPTION 'Invalid booking reference returned a result';
    END IF;
END;
$permissions$;

COMMIT;
