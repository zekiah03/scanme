"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { generateToken } from "@/lib/tokens";
import { audit } from "@/lib/audit";

async function requireGuardian() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, userId: user.id };
}

// ── Create a dependent + its first active QR token ──────────────────────────
const CreateDependent = z.object({
  internal_display_name: z.string().min(1).max(120),
  nickname: z.string().max(120).optional(),
  critical_medical_notes: z.string().max(4000).optional(),
  allergies: z.string().max(2000).optional(),
  medications: z.string().max(2000).optional(),
  emergency_instructions: z.string().max(4000).optional(),
  child_safety_mode: z.coerce.boolean().optional(),
  dementia_support_mode: z.coerce.boolean().optional(),
  medical_alert_mode: z.coerce.boolean().optional(),
});

export async function createDependent(formData: FormData) {
  const { supabase, userId } = await requireGuardian();
  const input = CreateDependent.parse(Object.fromEntries(formData));

  const { data: dep, error } = await supabase
    .from("dependent_profiles")
    .insert({ ...input, guardian_id: userId })
    .select("id")
    .single();
  if (error || !dep) throw new Error(error?.message ?? "Could not create dependent");

  const token = generateToken();
  const { error: tErr } = await supabase
    .from("qr_tokens")
    .insert({ dependent_id: dep.id, guardian_id: userId, token, status: "active" });
  if (tErr) throw new Error(tErr.message);

  await audit({
    actor: "guardian",
    actorId: userId,
    action: "dependent.create",
    dependentId: dep.id,
  });

  revalidatePath("/dashboard");
  redirect(`/dashboard/dependents/${dep.id}`);
}

// ── Update profile fields ───────────────────────────────────────────────────
export async function updateDependent(dependentId: string, formData: FormData) {
  const { supabase, userId } = await requireGuardian();
  const input = CreateDependent.partial().parse(Object.fromEntries(formData));

  const { error } = await supabase
    .from("dependent_profiles")
    .update(input)
    .eq("id", dependentId); // RLS still enforces guardian ownership
  if (error) throw new Error(error.message);

  await audit({
    actor: "guardian",
    actorId: userId,
    action: "dependent.update",
    dependentId,
  });
  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

// ── Rotate token: issue a new active token and revoke the old one ───────────
export async function rotateToken(dependentId: string) {
  const { supabase, userId } = await requireGuardian();

  // Revoke any currently-active token. Old QR codes stop working immediately.
  await supabase
    .from("qr_tokens")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("dependent_id", dependentId)
    .eq("status", "active");

  const token = generateToken();
  const { error } = await supabase
    .from("qr_tokens")
    .insert({ dependent_id: dependentId, guardian_id: userId, token, status: "active" });
  if (error) throw new Error(error.message);

  await supabase
    .from("dependent_profiles")
    .update({ active_qr_status: "active" })
    .eq("id", dependentId);

  await audit({
    actor: "guardian",
    actorId: userId,
    action: "token.rotate",
    dependentId,
  });
  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

// ── Revoke token: dependent has no working QR until rotated again ───────────
export async function revokeToken(dependentId: string) {
  const { supabase, userId } = await requireGuardian();
  await supabase
    .from("qr_tokens")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("dependent_id", dependentId)
    .eq("status", "active");
  await supabase
    .from("dependent_profiles")
    .update({ active_qr_status: "revoked" })
    .eq("id", dependentId);
  await audit({ actor: "guardian", actorId: userId, action: "token.revoke", dependentId });
  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

// ── Lost mode toggle (safe message only) ────────────────────────────────────
export async function setLostMode(
  dependentId: string,
  enabled: boolean,
  safeMessage?: string,
) {
  const { supabase, userId } = await requireGuardian();
  const { error } = await supabase
    .from("dependent_profiles")
    .update({
      lost_mode_enabled: enabled,
      ...(safeMessage !== undefined ? { lost_mode_safe_message: safeMessage || null } : {}),
    })
    .eq("id", dependentId);
  if (error) throw new Error(error.message);
  await audit({
    actor: "guardian",
    actorId: userId,
    action: enabled ? "lost_mode.on" : "lost_mode.off",
    dependentId,
  });
  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

// Form wrapper for the lost-mode panel.
export async function updateLostModeForm(formData: FormData) {
  const dependentId = String(formData.get("dependent_id"));
  const enabled = formData.get("enabled") === "true";
  const safeMessage = String(formData.get("safe_message") ?? "");
  await setLostMode(dependentId, enabled, safeMessage);
}

// Form wrappers for token actions (so they can be used as <form action={…}>).
export async function rotateTokenForm(formData: FormData) {
  await rotateToken(String(formData.get("dependent_id")));
}
export async function revokeTokenForm(formData: FormData) {
  await revokeToken(String(formData.get("dependent_id")));
}
export async function deleteDependentForm(formData: FormData) {
  await deleteDependent(String(formData.get("dependent_id")));
}

// ── Resolve a scan event ────────────────────────────────────────────────────
export async function resolveEvent(eventId: string) {
  const { supabase, userId } = await requireGuardian();
  await supabase
    .from("scan_events")
    .update({ resolved: true, resolved_at: new Date().toISOString() })
    .eq("id", eventId);
  await audit({ actor: "guardian", actorId: userId, action: "event.resolve" });
  revalidatePath("/dashboard/events");
}

// ── Create a temporary, expiring reveal link (the approved disclosure) ──────
const FIELD_KEYS = [
  "callback_number",
  "nickname",
  "handling_instructions",
  "handover_instructions",
  "severe_allergies",
  "critical_medication",
  "emergency_steps",
] as const;

export async function createRevealLink(formData: FormData) {
  const { supabase, userId } = await requireGuardian();
  const dependentId = String(formData.get("dependent_id"));
  const kind = formData.get("kind") === "medical" ? "medical" : "general";
  const ttlMinutes = Math.min(
    Math.max(parseInt(String(formData.get("ttl_minutes") ?? "60"), 10) || 60, 5),
    1440,
  );
  const maxViews = Math.min(
    Math.max(parseInt(String(formData.get("max_views") ?? "10"), 10) || 10, 1),
    100,
  );

  // Build the frozen snapshot from ONLY the fields the guardian filled in. The
  // full profile is never copied — only these explicit values.
  const payload: Record<string, string> = {};
  for (const key of FIELD_KEYS) {
    const v = formData.get(`field_${key}`);
    if (typeof v === "string" && v.trim()) payload[key] = v.trim().slice(0, 2000);
  }
  if (Object.keys(payload).length === 0) {
    throw new Error("Select at least one field to share.");
  }

  const linkToken = generateToken();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();

  const { error } = await supabase.from("temporary_reveal_links").insert({
    dependent_id: dependentId,
    guardian_id: userId,
    link_token: linkToken,
    kind,
    payload,
    expires_at: expiresAt,
    max_views: maxViews,
  });
  if (error) throw new Error(error.message);

  // If this disclosure answers a pending reveal request, mark it approved.
  await supabase
    .from("reveal_requests")
    .update({ state: "approved", decided_at: new Date().toISOString() })
    .eq("dependent_id", dependentId)
    .eq("state", "pending");

  await audit({
    actor: "guardian",
    actorId: userId,
    action: "reveal.approve",
    dependentId,
    metadata: { kind, fields: Object.keys(payload), ttlMinutes, maxViews },
  });

  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

export async function revokeRevealLink(linkId: string, dependentId: string) {
  const { supabase, userId } = await requireGuardian();
  await supabase.from("temporary_reveal_links").update({ revoked: true }).eq("id", linkId);
  await audit({
    actor: "guardian",
    actorId: userId,
    action: "reveal.revoke",
    dependentId,
    metadata: { linkId },
  });
  revalidatePath(`/dashboard/dependents/${dependentId}`);
}

// ── Data subject rights: export + delete (RA 10173) ─────────────────────────
export async function deleteDependent(dependentId: string) {
  const { supabase, userId } = await requireGuardian();
  // ON DELETE CASCADE removes contacts, tokens, scans, reveals, links.
  await supabase.from("dependent_profiles").delete().eq("id", dependentId);
  await audit({
    actor: "guardian",
    actorId: userId,
    action: "dependent.delete",
    dependentId,
  });
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

const GuardianSettings = z.object({
  full_name: z.string().max(120).optional(),
  notify_email: z.string().email().or(z.literal("")).optional(),
  notify_sms: z.string().max(40).optional(),
});

export async function updateGuardianSettings(formData: FormData) {
  const { supabase, userId } = await requireGuardian();
  const input = GuardianSettings.parse(Object.fromEntries(formData));
  const { error } = await supabase
    .from("guardians")
    .update({
      full_name: input.full_name || null,
      notify_email: input.notify_email || null,
      notify_sms: input.notify_sms || null,
    })
    .eq("id", userId);
  if (error) throw new Error(error.message);
  await audit({ actor: "guardian", actorId: userId, action: "settings.update" });
  revalidatePath("/dashboard/settings");
}

// Full account deletion (data subject right). Removes the auth user, which
// cascades to guardians → dependents → everything. Requires the admin client.
export async function deleteAccount() {
  const { userId } = await requireGuardian();
  await audit({ actor: "guardian", actorId: userId, action: "account.delete" });
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  await admin.auth.admin.deleteUser(userId);
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
