# Privacy & compliance note — Philippines (RA 10173)

> **This is engineering documentation, not legal advice.** Before launching,
> the operator must complete a **Privacy Impact Assessment (PIA)** and designate
> a **Data Protection Officer (DPO)** as expected under the Data Privacy Act of
> 2012 (RA 10173) and National Privacy Commission (NPC) issuances.

SafeRelay QR processes **sensitive personal information** (health data) about
some of the most protected data subjects (children, the elderly, people with
disabilities). The design reflects that.

## How each principle is handled in code

| DPA principle | Where it's addressed |
|---|---|
| **Sensitive info requires explicit, informed consent and tight restriction** | Medical fields are never public. They are released only via a guardian-created, expiring `temporary_reveal_links` snapshot (`emergency_medical_only` visibility). The "Relay, not Reveal" RPC boundary enforces this server-side. |
| **Children = highest protection tier; parent/guardian control** | Only an authenticated guardian can create or edit a dependent (RLS `guardian_id = auth.uid()`). `child_safety_mode` is internal-only and **never** exposed on the public page — the page never reveals that a dependent is a child or vulnerable. Disclosure paths stay minimal. |
| **Data minimization & purpose limitation** | The scan page receives a fixed safe whitelist only. Raw IPs are never stored — only a salted HMAC for abuse detection. Finder free-text and callback numbers are length-capped. Reveal links carry only the fields the guardian picks. |
| **Data subject rights — access, export, erasure** | Guardian export: `GET /api/export`. Erasure: per-dependent delete and full-account delete (cascades all data). |
| **Access logging** | `audit_logs` records scans, notifications, reveals, disclosures, approvals, exports, and deletions, with actor, action, timestamp, and salted IP. |
| **Breach-response posture (72-hour NPC notification feasibility)** | Centralized audit trail + clear data inventory (8 tables, documented schema) make scoping an incident and notifying the NPC and affected data subjects within 72 hours feasible. Operator must still define an incident-response runbook. |

## Operator responsibilities before launch (not handled by code)

1. Complete a **PIA** for the specific deployment and population served.
2. Appoint a **DPO** and publish contact details.
3. Publish a **privacy notice** describing purpose, retention, and rights, in
   language guardians understand (English now; Filipino recommended — the app's
   `lib/i18n.ts` is structured to add it).
4. Define **retention limits** for `scan_events` and `audit_logs` and schedule
   purges (the schema supports time-based deletion).
5. Put a **Data Processing / sub-processor** posture in place for Supabase,
   Resend, Vercel, and any SMS provider.
6. Obtain **explicit guardian consent** at signup for processing the dependent's
   sensitive information for the emergency-relay purpose only.
7. Establish an **incident-response runbook** meeting the NPC's notification
   timelines.
