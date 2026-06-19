import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Write a guardian-side audit entry (profile edits, token rotation, reveal
 * approvals, exports, deletions). Anonymous-side audit entries are written by
 * the SECURITY DEFINER RPCs in SQL. Audit writes must never block the primary
 * action, so failures are logged and swallowed.
 */
export async function audit(entry: {
  actor: "guardian" | "system";
  actorId: string | null;
  action: string;
  dependentId?: string | null;
  tokenId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor: entry.actor,
      actor_id: entry.actorId,
      action: entry.action,
      dependent_id: entry.dependentId ?? null,
      token_id: entry.tokenId ?? null,
      metadata: entry.metadata ?? {},
    });
  } catch (err) {
    console.error("[audit] failed to write audit log", entry.action, err);
  }
}
