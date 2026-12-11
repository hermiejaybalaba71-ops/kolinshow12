"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { Sidebar, type SidebarItem, type NotificationItem } from "@/components/layout/sidebar";
import { useInactivityLogout } from "@/lib/inactivity-logout";

const MENU_ITEMS: SidebarItem[] = [
  { label: "Dashboard", href: "/student", icon: "🏠", processFn: "2.0" },
  { label: "View Available Scholarship Programs", href: "/student/programs", icon: "📋", processFn: "3.0" },
  { label: "Submit / Apply Scholarships", href: "/student/apply", icon: "📝", processFn: "4.0" },
  { label: "Scholarships Status", href: "/student/status", icon: "📈", processFn: "5.0" },
  { label: "Notifications", href: "/student/notifications", icon: "🔔", processFn: "6.0" },
  { label: "Announcements", href: "/student/announcements", icon: "📢", processFn: "7.0" },
  { label: "Early Warning Alerts Detection", href: "/student/alerts", icon: "⚠️", processFn: "8.0" },
  { label: "Profile & Documents", href: "/student/profile", icon: "👤", processFn: "9.0" },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  useInactivityLogout();
  const [username, setUsername] = useState("Student");
  const [notifCount, setNotifCount] = useState(0);
  useEffect(() => {
    const sb = getSupabase();
    sb.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.push("/login"); return; }
      const { data: rows } = await sb.from("users").select("username, role").eq("auth_user_id", session.user.id);
      const row = (rows || []).find((u) => u.role !== "Student") || rows?.[0];
      if (!row) { router.push("/login"); return; }
      if (row.username) setUsername(row.username);
      if (row.role && row.role !== "Student") {
        const home = row.role === "Admin" ? "/admin" : row.role === "CHED" ? "/ched" : "/faculty";
        router.replace(home);
        return;
      }
      sb.from("users").select("user_id").eq("auth_user_id", session.user.id).maybeSingle().then(({ data: userRow }) => {
        if (!userRow) return;
        sb.from("student_accounts").select("student_id").eq("user_id", userRow.user_id).maybeSingle().then(({ data: sa }) => {
          if (!sa) return;
          Promise.all([
            sb.from("notifications").select("notification_id", { count: "exact", head: true }).eq("student_id", sa.student_id).eq("status", "Unread"),
            sb.from("announcements").select("announcement_id", { count: "exact", head: true }).eq("student_id", sa.student_id).eq("status", "Unread"),
          ]).then(([notifs, announcements]) => {
            setNotifCount((notifs.count ?? 0) + (announcements.count ?? 0));
          });
        });
      });
    });
  }, [router]);
  const handleLogout = async () => { await getSupabase().auth.signOut(); router.push("/login"); };

  // Facebook-style bell: the student's recent notifications and announcements;
  // clicking one marks it "Read" in its own table so it disappears from the
  // popup and the unread badge drops.
  async function fetchNotifications() {
    const sb = getSupabase();
    const { data: userRow } = await sb.from("users").select("user_id").eq("auth_user_id", (await sb.auth.getSession()).data.session?.user?.id || "").maybeSingle();
    if (!userRow) return [];
    const { data: sa } = await sb.from("student_accounts").select("student_id").eq("user_id", userRow.user_id).maybeSingle();
    if (!sa) return [];
    const [notifs, announcements] = await Promise.all([
      sb
        .from("notifications")
        .select("notification_id, title, date_sent, status")
        .eq("student_id", sa.student_id)
        .order("date_sent", { ascending: false })
        .limit(15),
      sb
        .from("announcements")
        .select("announcement_id, title, message, date_sent, status")
        .eq("student_id", sa.student_id)
        .order("date_sent", { ascending: false })
        .limit(15),
    ]);
    return [
      ...(notifs.data || []).map((n) => ({
        id: `notification:${n.notification_id}`,
        title: n.title,
        message: undefined,
        meta: (n.date_sent || "").slice(0, 10),
        unread: n.status !== "Read",
        sort: n.date_sent || "",
      })),
      ...(announcements.data || []).map((a) => ({
        id: `announcement:${a.announcement_id}`,
        title: a.title,
        message: a.message,
        meta: (a.date_sent || "").slice(0, 10),
        unread: a.status !== "Read",
        sort: a.date_sent || "",
      })),
    ]
      .sort((a, b) => b.sort.localeCompare(a.sort))
      .slice(0, 15)
      .map((item) => ({
        id: item.id,
        title: item.title,
        message: item.message,
        meta: item.meta,
        unread: item.unread,
      }));
  }
  async function onNotificationClick(n: NotificationItem) {
    const sb = getSupabase();
    const [kind, rawId] = n.id.split(":");
    const id = Number(rawId);
    if (kind === "announcement") {
      await sb.from("announcements").update({ status: "Read" }).eq("announcement_id", id);
    } else {
      await sb.from("notifications").update({ status: "Read" }).eq("notification_id", id);
    }
  }
  return (
    <div className="min-h-screen bg-[#FAF7F5]">
      <Sidebar items={MENU_ITEMS} title="St. Peter's College" subtitle="Student Portal" username={username} userRole="Student" onLogout={handleLogout} notificationCount={notifCount} notificationHref="/student/notifications" fetchNotifications={fetchNotifications} onNotificationClick={onNotificationClick} />
      <main className="min-h-screen p-4 pt-16 lg:ml-64 lg:p-8 lg:pt-6">{children}</main>
    </div>
  );
}
