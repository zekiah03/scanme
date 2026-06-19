-- Resolves Supabase database linter advisories after the initial migration.

-- 0011 function_search_path_mutable: pin search_path on the trigger helper.
create or replace function set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end; $$;

-- 0028/0029 anon|authenticated_security_definer_function_executable:
-- handle_new_user is a trigger function only. It must never be callable directly
-- via PostgREST (/rest/v1/rpc/handle_new_user), so revoke EXECUTE from the API
-- roles. The trigger on auth.users still fires (it runs as the table owner).
--
-- NOTE: the three public_* RPCs intentionally remain anon-executable — that is
-- the whole "Relay, not Reveal" design. The advisor warnings for them are
-- expected and acceptable: they whitelist their output columns and are the only
-- sanctioned public data path.
revoke all on function handle_new_user() from public, anon, authenticated;
