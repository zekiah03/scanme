# SafeRelay QR

A privacy-first emergency relay app for vulnerable people — children, the
elderly, people with dementia, disabilities, or chronic illness.

Each protected person ("dependent") carries a unique QR tag. When a stranger
("finder") scans it, they **do not** see any personal or medical information.
They see a neutral support page that lets them **notify the guardian**. The
guardian then decides what, if anything, to disclose.

> ## Relay, not Reveal
> Notify the guardian first. Reveal sensitive information only after the guardian
> approves it. The anonymous scan page is *architecturally incapable* of
> returning profile, medical, address, diagnosis, or vulnerability data —
> enforced on the server (RLS + a whitelisting RPC), not just hidden in the UI.

---

## Tech stack

- **Next.js (App Router) + TypeScript**
- **Tailwind CSS** — mobile-first, high-contrast, large tap targets
- **Supabase** — Auth, PostgreSQL, Row Level Security
- **Resend** — guardian email alerts (SMS behind a provider interface)
- **`qrcode`** — QR generation
- **Vercel** — deploy target

## Architecture: two data planes

| Plane | Who | Reads | How it's enforced |
|------|-----|-------|-------------------|
| Guardian | Authenticated owner | Full dependent data, **own rows only** | Supabase RLS (`guardian_id = auth.uid()`) |
| Public | Anonymous finder | **Only** a whitelisted safe payload | A `SECURITY DEFINER` RPC; anon has **no** table SELECT |

The anonymous finder's browser can reach the database only through three
locked-down Postgres functions (`supabase/migrations/0001_init.sql`):

- `public_scan_payload(token)` → safe message + lost-mode flag + which actions
  are enabled. **Never** name, photo, medical, address, or the dependent id.
- `public_record_notification(...)` → records a scan/support request + audit.
  Returns only an opaque acknowledgement.
- `public_reveal_payload(link_token)` → returns the **frozen snapshot** a
  guardian chose for a temporary reveal link — never the live profile.

Because the `anon` role has **no SELECT grant** on any sensitive table and the
RPCs explicitly build their JSON from a fixed column whitelist, the scan page
*cannot* be widened from the client. That is the core guarantee.

---

## Project structure

```
supabase/
  migrations/0001_init.sql     # tables, RLS, the locked-down public RPCs
  migrations/0002_storage.sql  # private photo bucket + policies
  tests/rls_isolation_test.sql # proves cross-guardian + anon isolation
src/
  app/
    scan/[token]/              # PUBLIC: anonymous safe page (+ ScanActions)
    reveal/[link]/             # PUBLIC: guardian-approved reveal link
    api/scan/[token]/notify/   # POST: rate-limited notify → RPC → email
    api/export/                # guardian data export (RA 10173)
    login | signup | reset-password | update-password
    dashboard/                 # guardian UI (auth-gated by middleware)
      actions.ts               # server actions (RLS-scoped)
      dependents/[id]/         # manage, QR, lost mode, reveal links, print
      events/ settings/
  lib/
    supabase/{client,server,admin}.ts
    tokens.ts hash.ts ratelimit.ts qr.ts i18n.ts audit.ts types.ts env.ts
    notify/{email,sms}.ts
  middleware.ts                # session refresh + dashboard guard
```

---

## Local setup

1. **Install**
   ```bash
   npm install
   ```

2. **Create a Supabase project** (https://supabase.com) and apply the
   migrations. Either with the Supabase CLI:
   ```bash
   supabase link --project-ref <ref>
   supabase db push          # applies supabase/migrations/*
   ```
   …or paste `0001_init.sql` then `0002_storage.sql` into the SQL Editor.

3. **Configure env** — copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (verified sender)
   - `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_EMERGENCY_NUMBER`
   - `IP_HASH_SALT` (`openssl rand -hex 32`)
   - optional `UPSTASH_REDIS_REST_URL/TOKEN` for durable rate limiting

4. **Run**
   ```bash
   npm run dev      # http://localhost:3000
   npm run typecheck
   ```

5. **(Recommended) Run the RLS isolation test** against a local/branch DB:
   ```bash
   psql "$DATABASE_URL" -f supabase/tests/rls_isolation_test.sql
   ```

---

## Deploy to Vercel

1. Push this repo to GitHub and **Import** it in Vercel.
2. Add every variable from `.env.example` in **Project → Settings → Environment
   Variables**. Keep `SUPABASE_SERVICE_ROLE_KEY` and `IP_HASH_SALT` **without**
   the `NEXT_PUBLIC_` prefix so they stay server-only.
3. Set `NEXT_PUBLIC_APP_URL` to your production URL (e.g.
   `https://saferelay.vercel.app`). QR codes embed this URL.
4. In Supabase **Auth → URL Configuration**, add your Vercel URL to the allowed
   redirect URLs (for signup confirmation + password reset).
5. Deploy. Vercel auto-detects Next.js — no extra config needed.

---

## How a real incident flows

1. Finder scans the tag → `/scan/[token]` shows only the safe support page +
   a prominent **Call emergency services** button.
2. Finder taps **Notify guardian** (optionally **Share my location** with an
   explicit consent tap). A `scan_event` is recorded and the guardian gets an
   email/SMS alert. No personal data was shown.
3. For a medical emergency, the finder taps **Request emergency medical info**;
   they're reminded to call emergency services, and a pending `reveal_request`
   is created. Nothing is disclosed yet.
4. The guardian opens the dashboard, reviews, and (if appropriate) creates a
   **temporary reveal link** containing only the fields they pick. It expires,
   is view-capped, and is revocable.

Throughout, "Call emergency services" stays reachable so the finder is never
stuck waiting on the guardian.

See [`SECURITY_CHECKLIST.md`](./SECURITY_CHECKLIST.md) and
[`PRIVACY_COMPLIANCE.md`](./PRIVACY_COMPLIANCE.md).
