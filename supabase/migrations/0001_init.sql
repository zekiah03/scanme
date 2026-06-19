-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║ SafeRelay QR — schema, RLS, and the locked-down public-scan RPC.          ║
-- ║                                                                          ║
-- ║ DESIGN PRINCIPLE: "Relay, not Reveal."                                   ║
-- ║                                                                          ║
-- ║ There are two data planes:                                              ║
-- ║   1. Authenticated guardian plane — full dependent data, gated by RLS    ║
-- ║      to the guardian's own rows.                                         ║
-- ║   2. Anonymous public plane — can read ONLY a whitelisted "safe          ║
-- ║      payload", and ONLY through the SECURITY DEFINER RPCs at the bottom   ║
-- ║      of this file. Anon has NO table-level SELECT on any sensitive table. ║
-- ║                                                                          ║
-- ║ It is architecturally impossible for the anonymous scan page to read     ║
-- ║ profile / medical / address / diagnosis data, because the role it uses   ║
-- ║ has no grants on those tables and the RPC explicitly whitelists columns.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝

create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────────────────────
-- Enums
-- ─────────────────────────────────────────────────────────────────────────────
create type qr_status as enum ('active', 'revoked');

-- Default-deny visibility ladder. Every sensitive field defaults to 'private'.
create type field_visibility as enum (
  'private',                -- never leaves the guardian dashboard
  'guardian_approved',      -- only via an explicit, expiring reveal link
  'emergency_medical_only', -- only via an approved medical reveal
  'never_public'            -- hard ban, can never be shared on any path
);

create type reveal_kind as enum ('general', 'medical');
create type reveal_state as enum ('pending', 'approved', 'denied', 'expired');
create type actor_kind as enum ('guardian', 'anonymous', 'system');

-- ─────────────────────────────────────────────────────────────────────────────
-- guardians — one row per authenticated owner. id == auth.users.id.
-- ─────────────────────────────────────────────────────────────────────────────
create table guardians (
  id                  uuid primary key references auth.users (id) on delete cascade,
  email               text not null,
  full_name           text,
  notify_email        text,                 -- where alerts are sent (defaults to email)
  notify_sms          text,                 -- optional phone for SMS alerts
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- dependent_profiles — the protected person. MOSTLY PRIVATE. Never rendered on
-- the public scan page. The public RPC reads only a few non-sensitive columns.
-- ─────────────────────────────────────────────────────────────────────────────
create table dependent_profiles (
  id                     uuid primary key default gen_random_uuid(),
  guardian_id            uuid not null references guardians (id) on delete cascade,

  -- Identity (SENSITIVE — never public)
  internal_display_name  text not null,           -- guardian's label for the person
  nickname               text,
  private_photo_path     text,                    -- Supabase Storage path, private bucket

  -- Medical (SENSITIVE — emergency_medical_only at most)
  critical_medical_notes text,
  allergies              text,
  medications            text,
  emergency_instructions text,

  -- Mode flags (internal behaviour, never broadcast as a vulnerability label)
  child_safety_mode      boolean not null default false,
  dementia_support_mode  boolean not null default false,
  medical_alert_mode     boolean not null default false,

  -- Lost mode. The public-facing message is a SAFE, neutral string only.
  lost_mode_enabled      boolean not null default false,
  lost_mode_safe_message text,

  -- Per-field visibility ladder. Defaults to 'private' for everything sensitive.
  field_visibility       jsonb not null default jsonb_build_object(
    'nickname',               'private',
    'critical_medical_notes', 'emergency_medical_only',
    'allergies',              'emergency_medical_only',
    'medications',            'emergency_medical_only',
    'emergency_instructions', 'guardian_approved',
    'private_photo_path',     'never_public',
    'internal_display_name',  'never_public'
  ),

  active_qr_status       qr_status not null default 'active',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index on dependent_profiles (guardian_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- emergency_contacts — notified on scan / lost mode. SENSITIVE.
-- ─────────────────────────────────────────────────────────────────────────────
create table emergency_contacts (
  id             uuid primary key default gen_random_uuid(),
  dependent_id   uuid not null references dependent_profiles (id) on delete cascade,
  guardian_id    uuid not null references guardians (id) on delete cascade, -- denormalised for RLS
  name           text not null,
  phone          text,
  email          text,
  relationship   text,
  priority       int  not null default 100,   -- lower = contacted first
  notify_on_scan boolean not null default false,
  created_at     timestamptz not null default now()
);
create index on emergency_contacts (dependent_id);
create index on emergency_contacts (guardian_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- qr_tokens — the credential. One active token per dependent; rotation revokes
-- the prior token immediately. Tokens are >=128-bit random, URL-safe.
-- ─────────────────────────────────────────────────────────────────────────────
create table qr_tokens (
  id           uuid primary key default gen_random_uuid(),
  dependent_id uuid not null references dependent_profiles (id) on delete cascade,
  guardian_id  uuid not null references guardians (id) on delete cascade,
  token        text not null unique,
  status       qr_status not null default 'active',
  created_at   timestamptz not null default now(),
  revoked_at   timestamptz
);
create index on qr_tokens (dependent_id);
create index on qr_tokens (guardian_id);
-- At most one active token per dependent.
create unique index qr_tokens_one_active
  on qr_tokens (dependent_id) where (status = 'active');

-- ─────────────────────────────────────────────────────────────────────────────
-- scan_events — every scan + finder support request. Guardian-readable.
-- We store only a salted IP HASH, never a raw IP (data minimisation).
-- ─────────────────────────────────────────────────────────────────────────────
create table scan_events (
  id                uuid primary key default gen_random_uuid(),
  dependent_id      uuid not null references dependent_profiles (id) on delete cascade,
  guardian_id       uuid not null references guardians (id) on delete cascade,
  token_id          uuid references qr_tokens (id) on delete set null,
  ip_hash           text,
  user_agent        text,
  finder_message    text,
  finder_callback   text,
  finder_lat        double precision,
  finder_lng        double precision,
  finder_accuracy_m double precision,
  is_lost_mode      boolean not null default false,
  priority          int not null default 100,    -- lower = higher priority
  resolved          boolean not null default false,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now()
);
create index on scan_events (guardian_id, created_at desc);
create index on scan_events (dependent_id, created_at desc);
create index on scan_events (ip_hash, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- reveal_requests — a finder asked for more info; guardian must approve.
-- ─────────────────────────────────────────────────────────────────────────────
create table reveal_requests (
  id             uuid primary key default gen_random_uuid(),
  scan_event_id  uuid references scan_events (id) on delete set null,
  dependent_id   uuid not null references dependent_profiles (id) on delete cascade,
  guardian_id    uuid not null references guardians (id) on delete cascade,
  kind           reveal_kind not null default 'general',
  state          reveal_state not null default 'pending',
  created_at     timestamptz not null default now(),
  decided_at     timestamptz
);
create index on reveal_requests (guardian_id, state);

-- ─────────────────────────────────────────────────────────────────────────────
-- temporary_reveal_links — guardian-approved disclosure. The chosen fields are
-- SNAPSHOTTED here at creation, so the link can never widen to the full profile.
-- Time-limited, revocable, view-capped.
-- ─────────────────────────────────────────────────────────────────────────────
create table temporary_reveal_links (
  id            uuid primary key default gen_random_uuid(),
  dependent_id  uuid not null references dependent_profiles (id) on delete cascade,
  guardian_id   uuid not null references guardians (id) on delete cascade,
  link_token    text not null unique,
  kind          reveal_kind not null default 'general',
  -- A frozen snapshot: { "callback_number": "...", "nickname": "...", ... }.
  -- Only keys the guardian explicitly picked are present. The full profile is
  -- never stored here.
  payload       jsonb not null,
  expires_at    timestamptz not null,
  max_views     int not null default 10,
  view_count    int not null default 0,
  revoked       boolean not null default false,
  created_at    timestamptz not null default now()
);
create index on temporary_reveal_links (guardian_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- audit_logs — append-only record of scans, notifications, reveals, disclosures.
-- ─────────────────────────────────────────────────────────────────────────────
create table audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor        actor_kind not null,
  actor_id     uuid,                    -- guardian id when known, else null
  action       text not null,           -- e.g. 'scan', 'notify', 'reveal.approve'
  dependent_id uuid,
  token_id     uuid,
  ip_hash      text,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index on audit_logs (dependent_id, created_at desc);
create index on audit_logs (actor_id, created_at desc);

-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║ ROW LEVEL SECURITY                                                        ║
-- ║ Default deny: enable RLS on every table. Anon gets NO direct table access.║
-- ╚══════════════════════════════════════════════════════════════════════════╝
alter table guardians              enable row level security;
alter table dependent_profiles     enable row level security;
alter table emergency_contacts     enable row level security;
alter table qr_tokens              enable row level security;
alter table scan_events            enable row level security;
alter table reveal_requests        enable row level security;
alter table temporary_reveal_links enable row level security;
alter table audit_logs             enable row level security;

-- guardians: a guardian sees and edits only their own row.
create policy guardians_self_select on guardians
  for select using (id = auth.uid());
create policy guardians_self_insert on guardians
  for insert with check (id = auth.uid());
create policy guardians_self_update on guardians
  for update using (id = auth.uid()) with check (id = auth.uid());

-- dependent_profiles: scoped to the owning guardian.
create policy dp_owner_all on dependent_profiles
  for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- emergency_contacts
create policy ec_owner_all on emergency_contacts
  for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- qr_tokens
create policy qr_owner_all on qr_tokens
  for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- scan_events: guardian may read/update their own; inserts happen only via the
-- SECURITY DEFINER RPC (no anon insert policy exists, so anon cannot insert).
create policy se_owner_select on scan_events
  for select using (guardian_id = auth.uid());
create policy se_owner_update on scan_events
  for update using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- reveal_requests
create policy rr_owner_all on reveal_requests
  for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- temporary_reveal_links: guardian manages; anon reads only via RPC.
create policy trl_owner_all on temporary_reveal_links
  for all using (guardian_id = auth.uid()) with check (guardian_id = auth.uid());

-- audit_logs: guardian may read their own; writes happen only via SECURITY
-- DEFINER functions (no insert policy for normal roles).
create policy al_owner_select on audit_logs
  for select using (actor_id = auth.uid());

-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║ updated_at triggers                                                       ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end; $$;

create trigger trg_guardians_updated
  before update on guardians for each row execute function set_updated_at();
create trigger trg_dependents_updated
  before update on dependent_profiles for each row execute function set_updated_at();

-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║ THE LOCKED-DOWN PUBLIC PLANE                                              ║
-- ║                                                                          ║
-- ║ These SECURITY DEFINER functions are the ONLY way anon/finder traffic    ║
-- ║ touches the database. They run as the function owner (postgres), so they  ║
-- ║ can read the tables, but they explicitly return ONLY whitelisted fields.  ║
-- ║ search_path is pinned to prevent function-hijacking attacks.             ║
-- ╚══════════════════════════════════════════════════════════════════════════╝

-- 1) public_scan_payload(token)
--    Returns the SAFE payload only + records the scan. NEVER returns name,
--    photo, medical data, address, diagnosis, or the dependent's id.
create or replace function public_scan_payload(
  p_token     text,
  p_ip_hash   text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token    qr_tokens%rowtype;
  v_dep      dependent_profiles%rowtype;
  v_recent   int;
  v_distinct int;
begin
  -- Basic shape guard: tokens are long, URL-safe base64.
  if p_token is null or length(p_token) < 20 or p_token !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_token from qr_tokens where token = p_token;

  if not found or v_token.status <> 'active' then
    -- Do not leak whether a token ever existed; uniform "inactive" response.
    return jsonb_build_object('status', 'inactive');
  end if;

  select * into v_dep from dependent_profiles where id = v_token.dependent_id;
  if not found then
    return jsonb_build_object('status', 'inactive');
  end if;

  -- ── Abuse / anomaly mitigation (DB-backed, defence in depth) ──────────────
  if p_ip_hash is not null then
    -- Many scans from one IP in a short window.
    select count(*) into v_recent
      from scan_events
      where ip_hash = p_ip_hash and created_at > now() - interval '1 minute';
    -- One IP enumerating many DISTINCT tags (token-harvesting signal).
    select count(distinct dependent_id) into v_distinct
      from scan_events
      where ip_hash = p_ip_hash and created_at > now() - interval '10 minutes';

    if v_recent >= 30 or v_distinct >= 15 then
      insert into audit_logs (actor, action, dependent_id, token_id, ip_hash, metadata)
        values ('system', 'scan.rate_limited', v_dep.id, v_token.id, p_ip_hash,
                jsonb_build_object('recent', v_recent, 'distinct_tokens', v_distinct));
      return jsonb_build_object('status', 'rate_limited');
    end if;
  end if;

  -- Record the scan (guardian-visible) + audit trail.
  insert into scan_events (dependent_id, guardian_id, token_id, ip_hash, user_agent,
                           is_lost_mode, priority)
    values (v_dep.id, v_dep.guardian_id, v_token.id, p_ip_hash, p_user_agent,
            v_dep.lost_mode_enabled,
            case when v_dep.lost_mode_enabled then 10 else 100 end);

  insert into audit_logs (actor, action, dependent_id, token_id, ip_hash)
    values ('anonymous', 'scan', v_dep.id, v_token.id, p_ip_hash);

  -- ── THE SAFE PAYLOAD — whitelisted, neutral, non-identifying ──────────────
  return jsonb_build_object(
    'status', 'active',
    'support_message',
      'This person may need assistance. If it''s safe, please stay nearby. '
      || 'You can notify their guardian — no app or login required.',
    'lost_mode', v_dep.lost_mode_enabled,
    'lost_mode_message',
      case when v_dep.lost_mode_enabled then coalesce(
        v_dep.lost_mode_safe_message,
        'The guardian has been notified. If it''s safe, please stay with this '
        || 'person in a safe public place and avoid moving them far unless necessary.'
      ) else null end,
    'actions', jsonb_build_object(
      'notify_guardian', true,
      'share_location',  true,
      'send_message',    true,
      'request_medical', true,
      'call_emergency',  true
    )
  );
end;
$$;

-- 2) public_record_notification(...) — finder support request → scan_event +
--    optional reveal_request + audit. Returns a minimal acknowledgement only.
create or replace function public_record_notification(
  p_token      text,
  p_message    text default null,
  p_callback   text default null,
  p_lat        double precision default null,
  p_lng        double precision default null,
  p_accuracy   double precision default null,
  p_kind       text default 'general',
  p_ip_hash    text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token   qr_tokens%rowtype;
  v_dep     dependent_profiles%rowtype;
  v_scan_id uuid;
  v_recent  int;
  v_kind    reveal_kind;
begin
  if p_token is null or length(p_token) < 20 or p_token !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_token from qr_tokens where token = p_token;
  if not found or v_token.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;
  select * into v_dep from dependent_profiles where id = v_token.dependent_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;

  -- Rate limit notifications per IP (stricter than scans).
  if p_ip_hash is not null then
    select count(*) into v_recent
      from scan_events
      where ip_hash = p_ip_hash
        and finder_message is not null
        and created_at > now() - interval '5 minutes';
    if v_recent >= 5 then
      return jsonb_build_object('ok', false, 'reason', 'rate_limited');
    end if;
  end if;

  v_kind := case when p_kind = 'medical' then 'medical' else 'general' end;

  -- Truncate free text defensively (data minimisation + abuse mitigation).
  insert into scan_events (
    dependent_id, guardian_id, token_id, ip_hash, user_agent,
    finder_message, finder_callback, finder_lat, finder_lng, finder_accuracy_m,
    is_lost_mode, priority
  ) values (
    v_dep.id, v_dep.guardian_id, v_token.id, p_ip_hash, p_user_agent,
    nullif(left(coalesce(p_message, ''), 1000), ''),
    nullif(left(coalesce(p_callback, ''), 40), ''),
    p_lat, p_lng, p_accuracy,
    v_dep.lost_mode_enabled,
    case when v_dep.lost_mode_enabled or v_kind = 'medical' then 10 else 50 end
  ) returning id into v_scan_id;

  -- A medical request opens a pending reveal the guardian must approve.
  insert into reveal_requests (scan_event_id, dependent_id, guardian_id, kind)
    values (v_scan_id, v_dep.id, v_dep.guardian_id, v_kind);

  insert into audit_logs (actor, action, dependent_id, token_id, ip_hash, metadata)
    values ('anonymous', 'notify', v_dep.id, v_token.id, p_ip_hash,
            jsonb_build_object('kind', v_kind,
                               'has_location', (p_lat is not null),
                               'has_callback', (p_callback is not null)));

  -- Return ONLY an opaque acknowledgement — no profile data crosses this line.
  return jsonb_build_object('ok', true, 'scan_event_id', v_scan_id, 'kind', v_kind);
end;
$$;

-- 3) public_reveal_payload(link_token) — reads a guardian-approved, time-limited
--    reveal link. Returns ONLY the frozen snapshot, never the live profile.
create or replace function public_reveal_payload(
  p_link_token text,
  p_ip_hash    text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_link temporary_reveal_links%rowtype;
begin
  if p_link_token is null or length(p_link_token) < 20
     or p_link_token !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_link from temporary_reveal_links where link_token = p_link_token;
  if not found or v_link.revoked then
    return jsonb_build_object('status', 'revoked');
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_link.view_count >= v_link.max_views then
    return jsonb_build_object('status', 'expired');
  end if;

  update temporary_reveal_links
    set view_count = view_count + 1
    where id = v_link.id;

  insert into audit_logs (actor, action, dependent_id, ip_hash, metadata)
    values ('anonymous', 'reveal.view', v_link.dependent_id, p_ip_hash,
            jsonb_build_object('link_id', v_link.id, 'kind', v_link.kind));

  -- Return the frozen snapshot only.
  return jsonb_build_object(
    'status',  'active',
    'kind',    v_link.kind,
    'payload', v_link.payload,
    'expires_at', v_link.expires_at
  );
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
-- Anon/authenticated may EXECUTE the three locked-down functions, and nothing
-- else on the public tables. They have no direct SELECT on sensitive tables.
revoke all on function public_scan_payload(text, text, text) from public;
revoke all on function public_record_notification(text, text, text, double precision, double precision, double precision, text, text, text) from public;
revoke all on function public_reveal_payload(text, text) from public;

grant execute on function public_scan_payload(text, text, text) to anon, authenticated;
grant execute on function public_record_notification(text, text, text, double precision, double precision, double precision, text, text, text) to anon, authenticated;
grant execute on function public_reveal_payload(text, text) to anon, authenticated;

-- 4) Auto-provision a guardians row when a new auth user signs up.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.guardians (id, email, notify_email)
    values (new.id, new.email, new.email)
    on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
