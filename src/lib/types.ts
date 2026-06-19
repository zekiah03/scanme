// Hand-written types mirroring the schema. (You can replace these with
// `supabase gen types typescript` output once the project is linked.)

export type QrStatus = "active" | "revoked";

export type FieldVisibility =
  | "private"
  | "guardian_approved"
  | "emergency_medical_only"
  | "never_public";

export type RevealKind = "general" | "medical";
export type RevealState = "pending" | "approved" | "denied" | "expired";

export interface Guardian {
  id: string;
  email: string;
  full_name: string | null;
  notify_email: string | null;
  notify_sms: string | null;
  created_at: string;
  updated_at: string;
}

export interface DependentProfile {
  id: string;
  guardian_id: string;
  internal_display_name: string;
  nickname: string | null;
  private_photo_path: string | null;
  critical_medical_notes: string | null;
  allergies: string | null;
  medications: string | null;
  emergency_instructions: string | null;
  child_safety_mode: boolean;
  dementia_support_mode: boolean;
  medical_alert_mode: boolean;
  lost_mode_enabled: boolean;
  lost_mode_safe_message: string | null;
  field_visibility: Record<string, FieldVisibility>;
  active_qr_status: QrStatus;
  created_at: string;
  updated_at: string;
}

export interface QrToken {
  id: string;
  dependent_id: string;
  guardian_id: string;
  token: string;
  status: QrStatus;
  created_at: string;
  revoked_at: string | null;
}

export interface ScanEvent {
  id: string;
  dependent_id: string;
  guardian_id: string;
  token_id: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  finder_message: string | null;
  finder_callback: string | null;
  finder_lat: number | null;
  finder_lng: number | null;
  finder_accuracy_m: number | null;
  is_lost_mode: boolean;
  priority: number;
  resolved: boolean;
  resolved_at: string | null;
  created_at: string;
}

export interface RevealRequest {
  id: string;
  scan_event_id: string | null;
  dependent_id: string;
  guardian_id: string;
  kind: RevealKind;
  state: RevealState;
  created_at: string;
  decided_at: string | null;
}

export interface TemporaryRevealLink {
  id: string;
  dependent_id: string;
  guardian_id: string;
  link_token: string;
  kind: RevealKind;
  payload: Record<string, string>;
  expires_at: string;
  max_views: number;
  view_count: number;
  revoked: boolean;
  created_at: string;
}

// The whitelisted shape returned by public_scan_payload. NOTHING sensitive.
export interface SafeScanPayload {
  status: "active" | "inactive" | "invalid" | "rate_limited";
  support_message?: string;
  lost_mode?: boolean;
  lost_mode_message?: string | null;
  actions?: {
    notify_guardian: boolean;
    share_location: boolean;
    send_message: boolean;
    request_medical: boolean;
    call_emergency: boolean;
  };
}

export interface RevealPayloadResult {
  status: "active" | "expired" | "revoked" | "invalid";
  kind?: RevealKind;
  payload?: Record<string, string>;
  expires_at?: string;
}
