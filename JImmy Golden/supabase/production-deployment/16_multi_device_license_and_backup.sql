ALTER TABLE public.client_licenses
  ADD COLUMN IF NOT EXISTS allowed_machine_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS max_allowed_machines INTEGER NOT NULL DEFAULT 1;

UPDATE public.client_licenses
SET allowed_machine_ids = jsonb_build_array(bound_machine_id)
WHERE bound_machine_id IS NOT NULL
  AND TRIM(bound_machine_id) <> ''
  AND jsonb_array_length(COALESCE(allowed_machine_ids, '[]'::jsonb)) = 0;

UPDATE public.client_licenses
SET max_allowed_machines = 2
WHERE company_id = '715526d2-f05a-458f-8cf7-179ee172a7a1'::uuid;

DROP FUNCTION IF EXISTS private.rebind_sync_stream(UUID, UUID);
DROP FUNCTION IF EXISTS private.rebind_sync_stream(UUID, UUID, BOOLEAN);

CREATE OR REPLACE FUNCTION private.rebind_sync_stream(
    p_company_id UUID,
    p_stream_id UUID,
    p_force BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_last TIMESTAMPTZ;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext(p_company_id::text));

    SELECT last_financial_sync_at INTO v_last
    FROM public.mobile_sync_meta
    WHERE company_id = p_company_id
    FOR UPDATE;

    IF NOT COALESCE(p_force, FALSE) AND v_last IS NOT NULL AND v_last > now() - interval '30 minutes' THEN
        RETURN jsonb_build_object('success', false, 'status', 'stream_busy');
    END IF;

    UPDATE public.mobile_sync_meta
    SET stream_id = p_stream_id,
        last_applied_seq_no = 0,
        last_batch_hash = NULL
    WHERE company_id = p_company_id;

    RETURN jsonb_build_object('success', true, 'status', 'rebound');
END;
$$;

REVOKE ALL ON FUNCTION private.rebind_sync_stream(UUID, UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.rebind_sync_stream(UUID, UUID, BOOLEAN) TO service_role;
