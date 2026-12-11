import type { SupabaseClient } from "@supabase/supabase-js";

/** Enum values allowed by public.notification_type. */
export type SystemNotificationType =
  | "Announcement"
  | "Status Update"
  | "Warning"
  | "Scholarship";

export interface SystemNotificationInput {
  studentId: number;
  title: string;
  notificationType: SystemNotificationType;
  recipientRole?: string;
  /**
   * When a row for the same (student, title, type) already exists:
   *  - true  -> refresh its date and mark it Unread (status changes bubble up)
   *  - false -> leave it untouched (one-shot reminders stay one-shot)
   * Defaults to true.
   */
  refreshExisting?: boolean;
}

const MAX_TITLE = 255;

/**
 * Write a SYSTEM notification at most once per (student, title, type).
 *
 * Every automatic event (account created, application submitted, new
 * scholarship, status change, early warning, deadline reminder) goes through
 * here so re-running a flow never stacks duplicate rows. The caller supplies
 * its own Supabase client so this works in both browser components and
 * route handlers.
 */
export async function notifyOnce(
  sb: SupabaseClient,
  {
    studentId,
    title,
    notificationType,
    recipientRole = "Student",
    refreshExisting = true,
  }: SystemNotificationInput
): Promise<{ ok: boolean; error?: string }> {
  const safeTitle = title.slice(0, MAX_TITLE);

  const { data: existing, error: findErr } = await sb
    .from("notifications")
    .select("notification_id")
    .eq("student_id", studentId)
    .eq("title", safeTitle)
    .eq("notification_type", notificationType)
    .order("notification_id", { ascending: false })
    .limit(1);

  if (findErr) return { ok: false, error: findErr.message };

  const row = (existing || [])[0] as { notification_id: number } | undefined;
  if (row) {
    if (!refreshExisting) return { ok: true };
    const { error } = await sb
      .from("notifications")
      .update({ date_sent: new Date().toISOString(), status: "Unread" })
      .eq("notification_id", row.notification_id);
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  const { error } = await sb.from("notifications").insert({
    student_id: studentId,
    title: safeTitle,
    notification_type: notificationType,
    status: "Unread",
    recipient_role: recipientRole,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Broadcast one system notification to many students without creating
 * duplicates. Existing rows are left untouched - a broadcast is delivered
 * once per student per (title, type).
 */
export async function notifyManyOnce(
  sb: SupabaseClient,
  studentIds: number[],
  {
    title,
    notificationType,
    recipientRole = "Student",
  }: Omit<SystemNotificationInput, "studentId" | "refreshExisting">
): Promise<{ ok: boolean; delivered: number; error?: string }> {
  const safeTitle = title.slice(0, MAX_TITLE);
  const uniq = [...new Set(studentIds.filter((id) => Number.isFinite(id)))];
  if (!uniq.length) return { ok: true, delivered: 0 };

  const { data: existing, error: findErr } = await sb
    .from("notifications")
    .select("student_id")
    .eq("title", safeTitle)
    .eq("notification_type", notificationType)
    .in("student_id", uniq);

  if (findErr) return { ok: false, delivered: 0, error: findErr.message };

  const already = new Set(
    ((existing || []) as { student_id: number }[]).map((r) => Number(r.student_id))
  );
  const missing = uniq.filter((id) => !already.has(id));
  if (!missing.length) return { ok: true, delivered: 0 };

  const { error } = await sb.from("notifications").insert(
    missing.map((studentId) => ({
      student_id: studentId,
      title: safeTitle,
      notification_type: notificationType,
      status: "Unread",
      recipient_role: recipientRole,
    }))
  );
  return error
    ? { ok: false, delivered: 0, error: error.message }
    : { ok: true, delivered: missing.length };
}
