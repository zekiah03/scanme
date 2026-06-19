# Security checklist

Self-verification against the acceptance criteria. Each item lists **where** it
is enforced so you can audit it.

- [x] **The anonymous scan page renders zero personal/medical/address/diagnosis/
      vulnerability data — confirmed by the actual payload, not just the UI.**
  - The page (`src/app/scan/[token]/page.tsx`) only ever receives the JSON from
    `public_scan_payload()`. That RPC builds its result from a fixed `jsonb`
    whitelist: `status`, `support_message`, `lost_mode`, `lost_mode_message`
    (a safe neutral string), and `actions`. No name/photo/medical/address column
    is ever selected into the response, and the dependent's id is not returned.
  - Verify the wire payload: `supabase/tests/rls_isolation_test.sql` asserts the
    payload text contains none of the seeded sensitive values.

- [x] **The public data path goes through one whitelisting RPC; the client
      cannot widen it.**
  - The only public DB entry points are `public_scan_payload`,
    `public_record_notification`, `public_reveal_payload` (all `SECURITY
    DEFINER`, pinned `search_path`). `anon` has **no** SELECT grant on any
    sensitive table, so there is no alternate query path.

- [x] **RLS is enabled on every table; a guardian cannot read another guardian's
      rows (test included).**
  - `alter table … enable row level security` on all 8 tables; policies key on
    `auth.uid()`. Proven by `supabase/tests/rls_isolation_test.sql` case (a).

- [x] **Tokens are ≥128-bit random, URL-safe, revocable, and rotation
      invalidates the old token immediately.**
  - `src/lib/tokens.ts` uses 32 random bytes (256 bits) → base64url.
  - `rotateToken()` sets the old active token `status = 'revoked'` before
    inserting the new one; a partial unique index enforces one active token.
  - The scan RPC returns `inactive` for any non-`active` token.

- [x] **Rate limiting + basic bot/anomaly mitigation on public endpoints.**
  - Layer 1: `src/lib/ratelimit.ts` (Upstash if configured, else in-memory).
  - Layer 2 (DB, can't be bypassed): `public_scan_payload` denies when one IP
    hash makes ≥30 scans/min or touches ≥15 distinct dependents/10 min;
    `public_record_notification` caps messages per IP. Inputs are length-capped.

- [x] **Sensitive fields default to `private`.**
  - `dependent_profiles.field_visibility` defaults each sensitive field to
    `private` / `emergency_medical_only` / `never_public`. Nothing is public by
    default; the scan page never reads these fields at all.

- [x] **Reveal links expire, are revocable, and never expose the full profile.**
  - `temporary_reveal_links` stores a **frozen snapshot** of only the fields the
    guardian picked, plus `expires_at`, `max_views`, `revoked`.
    `public_reveal_payload` enforces all three and returns only the snapshot.

- [x] **Location is requested only on explicit opt-in and never placed in URL
      params.**
  - `ScanActions.tsx` calls `navigator.geolocation` only after a tap + browser
    consent, and sends coordinates in the POST **body**. No location in any URL.

- [x] **All scans, reveals, and disclosures are written to `audit_logs`.**
  - Anonymous side: written inside the RPCs (`scan`, `notify`, `reveal.view`,
    `scan.rate_limited`). Guardian side: `src/lib/audit.ts` records
    create/update, token rotate/revoke, lost-mode, reveal approve/revoke,
    export, delete.

- [x] **Guardian-initiated data export and deletion both work.**
  - Export: `GET /api/export` (RLS-scoped JSON download).
  - Delete: per-dependent (`deleteDependent`) and full account
    (`deleteAccount` via admin `auth.admin.deleteUser`, cascades everything).

- [x] **"Call emergency services" is always reachable on the scan page.**
  - Rendered as a prominent `tel:` button on every scan-page state (active,
    inactive, rate-limited) and on the reveal page — never gated behind approval.

## Additional hardening

- Security headers (`next.config.mjs`): `X-Frame-Options: DENY`, `nosniff`,
  strict `Referrer-Policy`, `Permissions-Policy` (geolocation self only, camera/
  mic off), HSTS.
- Scan/reveal pages are `noindex` and `force-dynamic` (never cached/indexed).
- IP addresses are never stored raw — only a salted HMAC (`src/lib/hash.ts`).
- Service-role key is server-only (`src/lib/supabase/admin.ts`, `server-only`).

## Known limitations / production to-dos

- In-memory rate limiting is per-instance; configure **Upstash** for production.
- SMS is a no-op until a provider is wired into `src/lib/notify/sms.ts`.
- Add CAPTCHA/Turnstile on the notify endpoint if abuse appears.
- Run `supabase/tests/rls_isolation_test.sql` in CI against a disposable branch.
