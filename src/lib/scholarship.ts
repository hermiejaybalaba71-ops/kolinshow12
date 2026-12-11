"use client";

import { getSupabase } from "@/lib/supabase/browser";
import { notifyOnce } from "@/lib/notifications";

interface ApplicationLike {
  application_id: number;
  student_id: number;
  application_status?: string;
  scholarship_programs?: { scholarship_name?: string } | { scholarship_name?: string }[];
}

function scholarshipNameFor(app: ApplicationLike | undefined): string {
  if (!app) return "a scholarship";
  if (app.scholarship_programs && !Array.isArray(app.scholarship_programs)) {
    return app.scholarship_programs.scholarship_name || "a scholarship";
  }
  if (Array.isArray(app.scholarship_programs)) {
    return app.scholarship_programs[0]?.scholarship_name || "a scholarship";
  }
  return "a scholarship";
}

/** Notifications are a title-only system log - no message column. */
export async function notifyStudentStatus(
  studentId: number,
  app: ApplicationLike | undefined,
  status: string
): Promise<void> {
  const scholarship = scholarshipNameFor(app);
  const title =
    status === "Approved"
      ? `Application Approved - "${scholarship}"`
      : status === "Not Approved"
        ? `Application Not Approved - "${scholarship}"`
        : `Application Pending Review - "${scholarship}"`;
  // Dedupe-safe: re-approving the same application refreshes the existing row
  // instead of stacking a second identical notification.
  await notifyOnce(getSupabase(), {
    studentId,
    title,
    notificationType: "Status Update",
  });
}

/**
 * Keep at most ONE approved application per student.
 *
 * Call this AFTER the new approval(s) have been written to the database.
 * Every other application of the same student that is currently Approved is
 * swapped back to Pending and its `scholarship_approval` row is removed, so
 * an application can never keep an "Approved" approval record while its
 * status says otherwise (that mismatch made the tab counts disagree).
 *
 * Pending and Not Approved siblings are left untouched: they are handled
 * explicitly from the Approval List (Re-approve / Back to Pending), which is
 * what lets the Not Approved queue shrink one row at a time.
 *
 * If the batch itself approved several applications of the same student,
 * only the first one stays Approved; the rest are swapped back.
 *
 * Returns how many applications ended up Approved, how many were swapped
 * back, and the swapped application ids so the caller can refresh its state.
 */
export async function swapApprovedSiblings(
  approvedApps: { application_id: number; student_id: number }[]
): Promise<{ approvedCount: number; swappedCount: number; swappedIds: number[] }> {
  if (!approvedApps.length) return { approvedCount: 0, swappedCount: 0, swappedIds: [] };
  const sb = getSupabase();

  // One approval per student: keep only the first target of each student.
  const keepByStudent = new Map<number, number>();
  for (const a of approvedApps) {
    if (!keepByStudent.has(a.student_id)) keepByStudent.set(a.student_id, a.application_id);
  }
  const keepIds = new Set(keepByStudent.values());
  const studentIds = [...keepByStudent.keys()];

  const { data: approvedRows, error } = await sb
    .from("scholarship_applications")
    .select("application_id, student_id, application_status, scholarship_programs(scholarship_name)")
    .in("student_id", studentIds)
    .eq("application_status", "Approved");

  if (error) {
    console.error("swapApprovedSiblings: could not load approved siblings", error);
    return { approvedCount: keepIds.size, swappedCount: 0, swappedIds: [] };
  }

  const toSwap = (approvedRows || []).filter((r) => !keepIds.has(r.application_id));
  if (!toSwap.length) return { approvedCount: keepIds.size, swappedCount: 0, swappedIds: [] };

  const swappedIds = toSwap.map((r) => r.application_id);
  const { error: updErr } = await sb
    .from("scholarship_applications")
    .update({ application_status: "Pending", remarks: null })
    .in("application_id", swappedIds);
  if (updErr) {
    console.error("swapApprovedSiblings: could not swap applications back to Pending", updErr);
    return { approvedCount: keepIds.size, swappedCount: 0, swappedIds: [] };
  }

  // Remove the stale approval rows last: the status is the source of truth
  // for the tab counts, the rows only feed the validation list.
  const { error: delErr } = await sb.from("scholarship_approval").delete().in("application_id", swappedIds);
  if (delErr) console.error("swapApprovedSiblings: could not remove stale approval rows", delErr);

  for (const row of toSwap) {
    await notifyStudentStatus(row.student_id, row, "Pending");
  }

  return { approvedCount: keepIds.size, swappedCount: toSwap.length, swappedIds };
}
