-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║ RLS isolation test (acceptance criterion).                                ║
-- ║                                                                          ║
-- ║ Proves:                                                                  ║
-- ║  (a) Guardian A cannot read Guardian B's dependent rows.                 ║
-- ║  (b) The anonymous role cannot SELECT sensitive tables directly.         ║
-- ║  (c) The public scan RPC returns NO identifying / medical data.          ║
-- ║                                                                          ║
-- ║ Run against a local Supabase (supabase db reset) or a disposable branch. ║
-- ║   psql "$DATABASE_URL" -f supabase/tests/rls_isolation_test.sql          ║
-- ║ Any failed assertion raises an exception and aborts.                     ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
begin;

-- Two fake auth users.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com')
on conflict do nothing;
-- The on_auth_user_created trigger creates guardians rows automatically.

-- Guardian A creates a dependent + active token (as the service/owner role).
insert into dependent_profiles (id, guardian_id, internal_display_name,
                                critical_medical_notes, allergies)
  values ('00000000-0000-0000-0000-0000000000d1',
          '00000000-0000-0000-0000-00000000000a',
          'Lola Maria', 'On blood thinners', 'Penicillin');
insert into qr_tokens (dependent_id, guardian_id, token)
  values ('00000000-0000-0000-0000-0000000000d1',
          '00000000-0000-0000-0000-00000000000a',
          'TEST_TOKEN_aaaaaaaaaaaaaaaaaaaaaaaaaaaa');

-- ── (a) Guardian B must see ZERO of Guardian A's dependents ────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from dependent_profiles
    where guardian_id = '00000000-0000-0000-0000-00000000000a';
  if n <> 0 then
    raise exception 'FAIL (a): Guardian B could read % of Guardian A''s rows', n;
  end if;
  raise notice 'PASS (a): cross-guardian read blocked by RLS';
end $$;

-- ── (b) Anonymous role cannot SELECT sensitive tables ───────────────────────
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare ok boolean := false;
begin
  begin
    perform 1 from dependent_profiles limit 1;
  exception when insufficient_privilege then
    ok := true;
  end;
  -- With RLS + no anon policy, the select simply returns nothing rather than
  -- erroring. Either zero rows or a privilege error is acceptable; leaking a
  -- row is not.
  if (select count(*) from dependent_profiles) <> 0 then
    raise exception 'FAIL (b): anon could read dependent_profiles directly';
  end if;
  raise notice 'PASS (b): anon has no direct read on dependent_profiles';
end $$;

-- ── (c) The public RPC returns only the safe payload ────────────────────────
do $$
declare payload jsonb;
declare blob text;
begin
  payload := public_scan_payload('TEST_TOKEN_aaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                                 'test-ip-hash', 'test-agent');
  blob := payload::text;
  if blob ilike '%Lola Maria%' or blob ilike '%blood thinners%'
     or blob ilike '%Penicillin%' or blob ilike '%0000000000d1%' then
    raise exception 'FAIL (c): safe payload leaked sensitive data: %', blob;
  end if;
  if payload->>'status' <> 'active' then
    raise exception 'FAIL (c): expected active status, got %', payload->>'status';
  end if;
  raise notice 'PASS (c): safe payload contains no identifying/medical data';
end $$;

rollback;  -- never persist test fixtures
