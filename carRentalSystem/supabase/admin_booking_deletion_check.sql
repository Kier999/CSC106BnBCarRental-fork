-- Run after admin_booking_deletion.sql. Read-only and rollback-only checks.
SELECT p.proname AS function_name,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_access,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_access
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN (
    'admin_delete_terminal_bookings', 'can_delete_queued_booking_proof',
    'get_admin_booking_proof_cleanup', 'admin_finish_booking_proof_cleanup'
)
ORDER BY p.proname;

SELECT pol.policyname, pol.roles, pol.cmd
FROM pg_policies pol
WHERE pol.schemaname = 'storage' AND pol.tablename = 'objects'
ORDER BY pol.policyname;

BEGIN;
-- Use a synthetic non-admin identity, never a real account.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = '00000000-0000-0000-0000-000000000000'::uuid) THEN
        RAISE EXCEPTION 'Synthetic identity unexpectedly belongs to an administrator';
    END IF;
END
$$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
DO $$
BEGIN
    -- Deliberately empty list: no real booking can be affected.
    BEGIN
        PERFORM public.admin_delete_terminal_bookings(ARRAY[]::bigint[]);
        RAISE EXCEPTION 'FAIL: non-admin could call delete RPC';
    EXCEPTION WHEN insufficient_privilege THEN
        IF SQLERRM <> 'Administrator access required' THEN RAISE; END IF;
    END;
    BEGIN
        PERFORM public.get_admin_booking_proof_cleanup();
        RAISE EXCEPTION 'FAIL: non-admin could read cleanup queue';
    EXCEPTION WHEN insufficient_privilege THEN
        IF SQLERRM <> 'Administrator access required' THEN RAISE; END IF;
    END;
    IF public.can_delete_queued_booking_proof('driver-licenses', 'no-real-file') IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'FAIL: non-admin could delete Storage file';
    END IF;
    BEGIN
        PERFORM public.admin_finish_booking_proof_cleanup('driver-licenses', ARRAY[]::text[]);
        RAISE EXCEPTION 'FAIL: non-admin could acknowledge cleanup';
    EXCEPTION WHEN insufficient_privilege THEN
        IF SQLERRM <> 'Administrator access required' THEN RAISE; END IF;
    END;
END
$$;
ROLLBACK;
