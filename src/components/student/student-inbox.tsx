"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/utils";
import { NOTIFICATION_TYPE_STYLES } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

interface Notification {
  notification_id: number;
  announcement_id?: number;
  student_id: number;
  title: string;
  /** Announcements keep a message; notifications are a title-only system log. */
  message?: string;
  notification_type: string;
  date_sent: string;
  is_read?: boolean;
  status?: string;
}

export type InboxMode = "notification" | "announcement";

/**
 * Separate student processes:
 *  - Notifications (status updates, warnings, scholarship updates) -> public.notifications
 *  - Announcements (school-wide announcements) -> public.announcements
 *
 * Each page reads its own table so the two processes never mix.
 */
export function StudentInbox({ mode }: { mode: InboxMode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [allNotifications, setAllNotifications] = useState<Notification[]>([]);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const PAGE_SIZE = 10;

  const isAnnouncement = mode === "announcement";
  const table = isAnnouncement ? "announcements" : "notifications";
  const idColumn = isAnnouncement ? "announcement_id" : "notification_id";
  const title = isAnnouncement ? "Announcements" : "Notifications";
  const description = isAnnouncement
    ? "School-wide announcements from the scholarship office."
    : "Automatic scholarship status updates and early-warning alerts.";

  useEffect(() => {
    let ignore = false;
    async function startFetching() {
      const sb = getSupabase();
      const { data: sessionData } = await sb.auth.getSession();
      if (!sessionData.session) {
        router.push("/login");
        return;
      }

      const { data: authUser } = await sb.auth.getUser();
      const userId = authUser.user?.id;
      if (!userId) { setLoading(false); return; }

      const userQuery = await sb
        .from("users")
        .select("user_id")
        .eq("auth_user_id", userId)
        .maybeSingle();

      if (userQuery.error || !userQuery.data) {
        setLoading(false);
        return;
      }

      const accountQuery = await sb
        .from("student_accounts")
        .select("student_id")
        .eq("user_id", userQuery.data.user_id)
        .maybeSingle();

      if (accountQuery.error || !accountQuery.data) {
        setLoading(false);
        return;
      }

      const sid = accountQuery.data.student_id;
      setStudentId(sid);

      let query = sb
        .from(table)
        .select("*")
        .eq("student_id", sid)
        .order("date_sent", { ascending: false });
      if (!isAnnouncement) {
        query = query.neq("notification_type", "Announcement");
      }
      const { data, error } = await query;

      if (!error && data) {
        const rows = data as (Notification & { announcement_id?: number })[];
        setAllNotifications(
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
  }, [router, reloadKey, isAnnouncement, table]);

  // Live-refresh when the admin/CHED/faculty sends a message.
  useEffect(() => {
    if (!studentId) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`student-${mode}-${studentId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `student_id=eq.${studentId}` },
        () => setReloadKey((k) => k + 1)
      )
      .subscribe();
    const poll = window.setInterval(() => setReloadKey((k) => k + 1), 30000);
    return () => {
      sb.removeChannel(channel);
      window.clearInterval(poll);
    };
  }, [studentId, mode, table]);

  const notifications = allNotifications.filter((n) =>
    isAnnouncement ? n.notification_type === "Announcement" : n.notification_type !== "Announcement"
  );

  async function markAllAsRead() {
    if (!studentId) return;
    const unread = notifications.filter((n) => n.status === "Unread");
    if (unread.length === 0) return;

    setMarkingAll(true);
    const sb = getSupabase();

    const ids = unread.map((n) => n.notification_id);
    const { error } = await sb
      .from(table)
      .update({ status: "Read" })
      .eq("student_id", studentId)
      .in(idColumn, ids);

    if (!error) {
      setAllNotifications((prev) => prev.map((n) => (ids.includes(n.notification_id) ? { ...n, status: "Read" } : n)));
    }

    setMarkingAll(false);
  }

  async function deleteNotification(id: number) {
    const sb = getSupabase();
    const { error } = await sb
      .from(table)
      .delete()
      .eq(idColumn, id);
    if (error) return;
    setAllNotifications((prev) => prev.filter((n) => n.notification_id !== id));
  }

  const unreadCount = notifications.filter((n) => n.status === "Unread").length;

  const totalPages = Math.max(1, Math.ceil(notifications.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = notifications.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (loading) {
    return <Spinner label={`Loading ${title.toLowerCase()}...`} />;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#241012]">{title}</h1>
          <p className="mt-1 text-xs text-[#6B5458]">{description}</p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllAsRead}
            disabled={markingAll}
            className="rounded-lg bg-[#7B1113] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#540111] disabled:opacity-60"
          >
            {markingAll ? "Marking\u2026" : `Mark all as read (${unreadCount})`}
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={isAnnouncement ? "📢" : "🔔"}
            title={isAnnouncement ? "No announcements yet" : "No notifications yet"}
            hint={isAnnouncement ? "School announcements will appear here." : "You will see updates here when available."}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 space-y-3">
            {pageItems.map((n) => (
              <div
                key={n.notification_id}
                className={`rounded-xl border p-5 shadow-sm ${
                  n.status === "Unread"
                    ? "border-[#7B1113]/20 bg-white"
                    : "border-[#241012]/[0.06] bg-[#FAF7F5]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {n.status === "Unread" && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#7B1113]" />
                      )}
                      <p
                        className={`text-xs ${
                          n.status === "Unread"
                            ? "font-bold text-[#241012]"
                            : "text-[#6B5458]"
                        }`}
                      >
                        {n.title}
                      </p>
                    </div>
                    {isAnnouncement && n.message && (
                      <p className="mt-1 text-xs text-[#6B5458]">{n.message}</p>
                    )}
                    <p className="mt-1 text-[11px] text-[#8B7376]">
                      {formatDateTime(n.date_sent)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {n.notification_type && (
                      <Badge className={NOTIFICATION_TYPE_STYLES[n.notification_type] || ""}>
                        {n.notification_type}
                      </Badge>
                    )}
                    <Badge
                      className={
                        n.status === "Unread"
                          ? "border-amber-200 bg-amber-100 text-amber-800"
                          : "border-[#241012]/[0.06] bg-[#F3EEEB] text-[#6B5458]"
                      }
                    >
                      {n.status === "Unread" ? "Unread" : "Read"}
                    </Badge>
                    <button
                      onClick={() => deleteNotification(n.notification_id)}
                      title={isAnnouncement ? "Delete this announcement" : "Delete this notification"}
                      className="rounded-lg border border-red-200 px-2 py-1 text-[10px] font-bold text-red-600 transition hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 text-xs">
            <p className="text-[#6B5458]">
              Showing {Math.min(notifications.length, safePage * PAGE_SIZE) - (safePage - 1) * PAGE_SIZE} of {notifications.length} {isAnnouncement ? "announcement(s)" : "notification(s)"}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="rounded-lg border border-[#241012]/[0.06] px-3 py-1.5 font-semibold text-[#241012] hover:bg-[#FAF7F5] disabled:cursor-not-allowed disabled:opacity-40"
              >
                &larr; Prev
              </button>
              <span className="font-semibold text-[#7B1113]">{safePage} / {totalPages}</span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="rounded-lg border border-[#241012]/[0.06] px-3 py-1.5 font-semibold text-[#241012] hover:bg-[#FAF7F5] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next &rarr;
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
