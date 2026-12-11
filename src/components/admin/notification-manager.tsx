"use client";

import toast from "react-hot-toast";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime, downloadCsv } from "@/lib/utils";
import { NOTIFICATION_TYPE_STYLES } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

interface StudentAccount {
  student_id: number;
  given_name?: string;
  last_name?: string;
  student_number?: string;
}

interface Notification {
  notification_id: number;
  student_id: number;
  title: string;
  /** Announcements keep a message; notifications are a title-only system log. */
  message?: string;
  notification_type: string;
  date_sent: string;
  status?: string;
  recipient_role?: string;
  student_accounts?: { given_name?: string; last_name?: string; student_number?: string };
}

export type BroadcastMode = "announcement" | "notification";

const MODE_CONFIG: Record<
  BroadcastMode,
  {
    type: "Announcement" | "Warning" | "Status Update";
    /** Physical table for this process. */
    table: "announcements" | "notifications";
    /** Primary key column on that table. */
    idColumn: "announcement_id" | "notification_id";
    /** Types this page lists - each process reads its own set. */
    listTypes: string[];
    /** Noun used when describing the rows on screen. */
    noun: string;
    title: string;
    heading: string;
    description: string;
    listTitle: string;
    emptyTitle: string;
    emptyHint: string;
    sendLabel: string;
    csvName: string;
    /** false = pure list page, no manual composer (rows arrive automatically). */
    showComposer: boolean;
    /** false = no CSV export button on this page. */
    showExport: boolean;
  }
> = {
  announcement: {
    type: "Announcement",
    table: "announcements",
    idColumn: "announcement_id",
    listTypes: [],
    noun: "announcement",
    title: "Announcements",
    heading: "Publish an Announcement",
    description: "Broadcast a school-wide announcement to all students, or target one student.",
    listTitle: "Published Announcements",
    emptyTitle: "No announcements published yet",
    emptyHint: "Published announcements will appear here.",
    sendLabel: "Publish Announcement",
    csvName: "announcements.csv",
    showComposer: true,
    showExport: true,
  },
  notification: {
    // Read-only system log: no manual send. Every row is written automatically -
    // applications, CHED decisions and faculty early-warning scans - and the
    // Admin sees every student's log. Each student only receives their own rows.
    type: "Warning",
    table: "notifications",
    idColumn: "notification_id",
    listTypes: [],
    noun: "notification",
    title: "Notifications",
    heading: "Notifications",
    description: "Automatic system log of scholarship updates and early-warning alerts for all students.",
    listTitle: "System Notification Log",
    emptyTitle: "No notifications yet",
    emptyHint: "Application updates, CHED decisions and early-warning alerts will appear here automatically.",
    sendLabel: "Send Warning",
    csvName: "notifications.csv",
    showComposer: false,
    showExport: false,
  },
};

/**
 * Shared component for the two separate Administrator processes:
 *  - Announcements  -> notification_type "Announcement", with a manual composer
 *  - Notifications  -> read-only system log of every automatic row
 *                      (application, CHED decision, early-warning scan)
 *
 * Each page reads its own physical table so the two processes never mix:
 *  - Announcements  -> public.announcements (Admin publishes, students receive)
 *  - Notifications  -> public.notifications (automatic system log)
 */
export function NotificationManager({ mode }: { mode: BroadcastMode }) {
  const config = MODE_CONFIG[mode];
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentAccount[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [adminUserId, setAdminUserId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [recipientMode, setRecipientMode] = useState<"all" | "student">("all");
  const [form, setForm] = useState({ student_id: "", title: "", message: "" });
  const [sending, setSending] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  useEffect(() => {
    let ignore = false;
    async function startFetching() {
      const sb = getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { router.push("/login"); return; }

      const { data: adminRow } = await sb
        .from("users")
        .select("user_id")
        .eq("auth_user_id", session.user.id)
        .maybeSingle();
      if (adminRow) setAdminUserId(adminRow.user_id);

      let notifQuery = sb
        .from(config.table)
        .select("*, student_accounts(given_name, last_name, student_number)")
        .order("date_sent", { ascending: false });
      if (config.listTypes.length) {
        notifQuery = notifQuery.in("notification_type", config.listTypes);
      }

      const [studentsQ, notifQ] = await Promise.all([
        sb.from("student_accounts").select("student_id, given_name, last_name, student_number").order("last_name", { ascending: true }),
        notifQuery,
      ]);

      if (!studentsQ.error) setStudents(studentsQ.data || []);
      if (!notifQ.error) {
        const rows = (notifQ.data || []) as (Notification & { announcement_id?: number })[];
        setNotifications(
          rows.map((row) => ({
            ...row,
            notification_id: row.notification_id ?? row.announcement_id ?? 0,
            notification_type: row.notification_type ?? "Announcement",
          }))
        );
      }
      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router, config.listTypes, config.table]);

  async function refreshNotifications() {
    const sb = getSupabase();
    let query = sb
      .from(config.table)
      .select("*, student_accounts(given_name, last_name, student_number)")
      .order("date_sent", { ascending: false });
    if (config.listTypes.length) {
      query = query.in("notification_type", config.listTypes);
    }
    const { data } = await query;
    if (data) {
      const rows = data as (Notification & { announcement_id?: number })[];
      setNotifications(
        rows.map((row) => ({
          ...row,
          notification_id: row.notification_id ?? row.announcement_id ?? 0,
          notification_type: row.notification_type ?? "Announcement",
        }))
      );
    }
  }

  const recipientName = students.find((s) => String(s.student_id) === form.student_id);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!form.title.trim() || !form.message.trim()) {
      setMessage({ type: "err", text: "Please add a title and a message." });
      return;
    }
    if (recipientMode === "student" && !form.student_id) {
      setMessage({ type: "err", text: "Please choose the student you want to notify." });
      return;
    }

    setSending(true);
    const sb = getSupabase();

    let baseRows: { student_id: number; title: string; message: string; status: string }[] = [];
    if (recipientMode === "all") {
      baseRows = students.map((s) => ({
        student_id: s.student_id,
        title: form.title.trim(),
        message: form.message.trim(),
        status: "Unread",
      }));
      if (!baseRows.length) {
        setSending(false);
        setMessage({ type: "err", text: "No students available to notify yet." });
        return;
      }
    } else {
      baseRows = [{
        student_id: Number(form.student_id),
        title: form.title.trim(),
        message: form.message.trim(),
        status: "Unread",
      }];
    }

    const rows: Record<string, unknown>[] = baseRows.map((row) =>
      mode === "announcement"
        ? { ...row, created_by: adminUserId }
        : {
            student_id: row.student_id,
            title: row.title,
            status: row.status,
            notification_type: config.type,
          }
    );

    const { error } = await sb.from(config.table).insert(rows);
    setSending(false);

    if (error) {
      setMessage({ type: "err", text: error.message });
      return;
    }

    const target = recipientMode === "all"
      ? `all ${rows.length} student(s)`
      : `${recipientName?.last_name || ""}, ${recipientName?.given_name || "student"}`;
    setMessage({ type: "ok", text: `${config.type} sent to ${target}.` });
    toast.success(`${config.type} sent to ${target}.`);
    setForm({ student_id: "", title: "", message: "" });
    refreshNotifications();
  }

  function exportCsv() {
    downloadCsv(config.csvName, notifications.map((n) => ({
      [config.idColumn]: n.notification_id,
      student: n.student_accounts ? `${n.student_accounts.last_name || ""}, ${n.student_accounts.given_name || ""}` : "All students",
      student_number: n.student_accounts?.student_number || "All students",
      title: n.title,
      ...(mode === "announcement" ? { message: n.message ?? "" } : {}),
      notification_type: n.notification_type,
      status: n.status ?? "Unread",
      date_sent: formatDateTime(n.date_sent),
    })));
    setMessage({ type: "ok", text: `Exported ${notifications.length} ${config.noun}(s) as CSV.` });
    toast.success(`Exported ${notifications.length} ${config.noun}(s) as CSV.`);
  }

  async function deleteNotification(id: number) {
    setMessage(null);
    const sb = getSupabase();
    const { error } = await sb
      .from(config.table)
      .delete()
      .eq(config.idColumn, id);
    if (error) {
      setMessage({ type: "err", text: error.message });
      return;
    }
    setNotifications((prev) => prev.filter((n) => n.notification_id !== id));
    setMessage({ type: "ok", text: `Deleted this ${config.noun}.` });
    toast.success(`Deleted this ${config.noun}.`);
  }

  const totalPages = Math.max(1, Math.ceil(notifications.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = notifications.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (loading) return <Spinner label={`Loading ${config.title.toLowerCase()}...`} color="maroon" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#241012]">{config.title}</h1>
          <p className="mt-1 text-xs text-[#8B7376]">{students.length} student(s) registered &middot; {notifications.length} {config.noun}(s) recorded.</p>
          {!config.showComposer && (
            <p className="mt-1 text-xs text-[#8B7376]">{config.description}</p>
          )}
        </div>
        {config.showExport && (
          <button
            onClick={exportCsv}
            disabled={!notifications.length}
            className="self-start rounded-xl border border-[#7B1113]/30 px-4 py-2.5 text-xs font-bold text-[#7B1113] transition hover:bg-[#7B1113]/5 disabled:opacity-40"
          >
            &#11015; Export CSV
          </button>
        )}
      </div>

      {message && (
        <div className={`rounded-xl border px-4 py-3 text-xs font-medium ${message.type === "ok" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>
          {message.text}
        </div>
      )}

      <div className={`grid gap-6 ${config.showComposer ? "lg:grid-cols-2" : ""}`}>
        {config.showComposer && (
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#241012]">{config.heading}</h2>
          <p className="mt-1 text-xs text-[#8B7376]">{config.description}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRecipientMode("all")}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${recipientMode === "all" ? "bg-[#7B1113] text-white" : "border border-[#241012]/[0.06] text-[#6B5458] hover:bg-[#7B1113]/5"}`}
            >
              All students ({students.length})
            </button>
            <button
              type="button"
              onClick={() => setRecipientMode("student")}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${recipientMode === "student" ? "bg-[#7B1113] text-white" : "border border-[#241012]/[0.06] text-[#6B5458] hover:bg-[#7B1113]/5"}`}
            >
              A specific student
            </button>
          </div>

          <form onSubmit={handleSend} className="mt-4 space-y-4">
            {recipientMode === "student" && (
              <label className="block text-xs font-semibold text-[#241012]">
                Recipient (Student)
                <select
                  value={form.student_id}
                  onChange={(e) => setForm({ ...form, student_id: e.target.value })}
                  required
                  className="mt-1.5 w-full rounded-xl border border-[#241012]/10 bg-white px-3.5 py-2.5 text-xs outline-none transition focus:border-[#7B1113] focus:ring-4 focus:ring-[#7B1113]/10"
                >
                  <option value="">Select a student...</option>
                  {students.map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      {s.last_name}, {s.given_name} ({s.student_number})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs font-semibold text-[#241012]">
              Title
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                className="mt-1.5 w-full rounded-xl border border-[#241012]/10 bg-white px-3.5 py-2.5 text-xs outline-none transition focus:border-[#7B1113] focus:ring-4 focus:ring-[#7B1113]/10"
                placeholder="Short and clear title"
              />
            </label>

            <label className="block text-xs font-semibold text-[#241012]">
              Message
              <textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                required
                rows={4}
                className="mt-1.5 w-full rounded-xl border border-[#241012]/10 bg-white px-3.5 py-2.5 text-xs outline-none transition focus:border-[#7B1113] focus:ring-4 focus:ring-[#7B1113]/10"
                placeholder="Write the announcement for the students..."
              />
            </label>

            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-xl bg-gradient-to-r from-[#7B1113] to-[#540111] px-4 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? "Sending..." : recipientMode === "all" ? `${config.sendLabel} to All Students (${students.length})` : config.sendLabel}
            </button>
          </form>
        </div>
        )}

        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#241012]">{config.listTitle}</h2>
            <span className="rounded-full bg-[#7B1113]/10 px-2.5 py-1 text-[10px] font-bold text-[#7B1113]">{notifications.length}</span>
          </div>

          {notifications.length === 0 ? (
            <div className="mt-4">
              <EmptyState icon={mode === "announcement" ? "&#128227;" : "&#128276;"} title={config.emptyTitle} hint={config.emptyHint} />
            </div>
          ) : (
            <>
              <ul className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                {pageItems.map((n) => (
                  <li key={n.notification_id} className="rounded-xl border border-[#241012]/[0.06] bg-[#FAF7F5]/50 p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold text-[#241012]">{n.title}</p>
                          <Badge className={NOTIFICATION_TYPE_STYLES[n.notification_type] || ""}>
                            {n.notification_type}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-[#6B5458]">
                          To: {n.student_accounts ? `${n.student_accounts.last_name}, ${n.student_accounts.given_name}` : "All students"}
                          {n.recipient_role ? ` · ${n.recipient_role}` : ""}
                        </p>
                        {n.message && (
                          <p className="mt-1 text-[11px] leading-relaxed text-[#8B7376]">{n.message}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[10px] text-[#8B7376]">{formatDateTime(n.date_sent)}</span>
                        {/* Notifications are an immutable system log; only
                            admin-published announcements can be deleted. */}
                        {mode === "announcement" && (
                          <button
                            onClick={() => deleteNotification(n.notification_id)}
                            className="rounded-lg border border-red-200 px-2 py-1 text-[10px] font-bold text-red-600 transition hover:bg-red-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#241012]/[0.06] pt-3 text-[11px]">
                <p className="text-[#8B7376]">Showing {pageItems.length} of {notifications.length}</p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="rounded-lg border border-[#241012]/[0.06] px-2.5 py-1 font-semibold text-[#6B5458] hover:bg-[#FAF7F5] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    &larr; Prev
                  </button>
                  <span className="font-semibold text-[#7B1113]">{safePage} / {totalPages}</span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="rounded-lg border border-[#241012]/[0.06] px-2.5 py-1 font-semibold text-[#6B5458] hover:bg-[#FAF7F5] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next &rarr;
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
