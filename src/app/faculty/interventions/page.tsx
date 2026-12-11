"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

interface StudentAccountMini {
  given_name: string;
  last_name: string;
  student_number: string;
}

interface ActiveAlertStudent {
  student_id: number;
  warning_id: number;
  risk_level?: string;
  average_grade?: number;
  gpa?: number;
  student_accounts?: StudentAccountMini | StudentAccountMini[];
}

interface InterventionRecord {
  intervention_id: number;
  title?: string;
  message: string;
  intervention_date: string;
  student_accounts?: StudentAccountMini | StudentAccountMini[];
}

function getSa(val: StudentAccountMini | StudentAccountMini[] | undefined): StudentAccountMini | undefined {
  if (!val) return undefined;
  return Array.isArray(val) ? val[0] : val;
}

export default function FacultyInterventionsPage() {
  return (
    <Suspense fallback={<Spinner label="Loading interventions..." color="green" />}>
      <FacultyInterventionsContent />
    </Suspense>
  );
}

function FacultyInterventionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedStudentId = searchParams.get("studentId") || "";

  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState("");
  const [activeStudents, setActiveStudents] = useState<ActiveAlertStudent[]>([]);
  const [recentInterventions, setRecentInterventions] = useState<InterventionRecord[]>([]);
  const [facultyUserId, setFacultyUserId] = useState<number | null>(null);

  const [targetStudent, setTargetStudent] = useState(preselectedStudentId);
  const [prevSelected, setPrevSelected] = useState(preselectedStudentId);
  if (prevSelected !== preselectedStudentId) {
    setPrevSelected(preselectedStudentId);
    setTargetStudent(preselectedStudentId);
  }
  const [interventionMsg, setInterventionMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let ignore = false;
    async function startFetching() {
      setFatalError("");
      const sb = getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }

      const { data: meData, error: meErr } = await sb
        .from("users")
        .select("*")
        .eq("auth_user_id", session.user.id)
        .maybeSingle();
      if (meErr || !meData) {
        setFatalError("Account not found.");
        setLoading(false);
        return;
      }
      if (meData.role !== "Faculty") {
        setFatalError("Faculty access is required.");
        setLoading(false);
        return;
      }
      setFacultyUserId(meData.user_id);

      const [studentsRes, interventionsRes] = await Promise.all([
        sb
          .from("early_warning_alerts")
          .select(
            "student_id, warning_id, risk_level, average_grade, gpa, student_accounts(given_name, last_name, student_number)"
          )
          .eq("status", "Active")
          .order("warning_date", { ascending: false }),
        sb
          .from("faculty_interventions")
          .select(
            "intervention_id, title, message, intervention_date, student_accounts(given_name, last_name, student_number)"
          )
          .order("intervention_date", { ascending: false })
          .limit(15),
      ]);

      if (!studentsRes.error) {
        const raw = studentsRes.data || [];
        const unique = raw.filter(
          (a: ActiveAlertStudent, i: number, self: ActiveAlertStudent[]) =>
            i === self.findIndex((b) => b.student_id === a.student_id)
        );
        setActiveStudents(unique);
      }
      if (!interventionsRes.error) {
        setRecentInterventions(interventionsRes.data || []);
      }
      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router]);

  async function handleSendIntervention(e: React.FormEvent) {
    e.preventDefault();
    setSuccessMsg("");
    setErrorMsg("");

    if (!targetStudent) {
      setErrorMsg("Please select an at-risk student first.");
      return;
    }
    if (!interventionMsg.trim()) {
      setErrorMsg("Please write the intervention message.");
      return;
    }

    setSending(true);
    const sb = getSupabase();
    // Link the intervention to the student's active alert when we have one,
    // so the record traces back to the warning that triggered it.
    const matched = activeStudents.find((s) => String(s.student_id) === String(targetStudent));
    const { error } = await sb.from("faculty_interventions").insert({
      student_id: Number(targetStudent),
      warning_id: matched?.warning_id ?? null,
      faculty_id: facultyUserId,
      title: "Academic Intervention",
      message: interventionMsg.trim(),
    });
    setSending(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    // Flip the alert's intervention status so every alerts page (faculty,
    // admin, student) shows that this scholar has been reached.
    if (matched) {
      await sb
        .from("early_warning_alerts")
        .update({ intervention_status: "Sent" })
        .eq("warning_id", matched.warning_id)
        .eq("student_id", matched.student_id);
    }

    setSuccessMsg(
      "Intervention recorded \u2014 it is logged in the interventions table and shown on the student's alerts page."
    );
    toast.success("Intervention sent to the student.");
    setInterventionMsg("");
    setTargetStudent("");

    const refreshed = await sb
      .from("faculty_interventions")
      .select(
        "intervention_id, title, message, intervention_date, student_accounts(given_name, last_name, student_number)"
      )
      .order("intervention_date", { ascending: false })
      .limit(15);
    if (!refreshed.error) {
      setRecentInterventions(refreshed.data || []);
    }
  }

  if (loading) return <Spinner label="Loading interventions..." color="green" />;

  if (fatalError) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-sm text-center">
          <p className="text-4xl">&#128683;</p>
          <h1 className="mt-3 text-lg font-bold text-[#241012]">{fatalError}</h1>
          <Link
            href="/"
            className="mt-5 inline-block rounded-lg bg-[#7B1113] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d]"
          >
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#241012]">
          Send Academic Intervention
        </h1>
        <p className="mt-1 text-xs text-[#6B5458]">
          Counsel and support at-risk scholars through targeted notifications.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left: Send Form */}
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#241012]">
            Send Academic Intervention
          </h2>
          <p className="mt-1 text-[11px] text-[#6B5458]">
            Select an at-risk student and compose a counseling message. The
            intervention is recorded in the faculty_interventions table and
            shows on the student&apos;s early-warning alerts page.
          </p>

          {successMsg && (
            <div className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700">
              {successMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSendIntervention} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#241012]">
                At-Risk Student
              </label>
              <select
                value={targetStudent}
                onChange={(e) => setTargetStudent(e.target.value)}
                className="w-full rounded-lg border border-[#241012]/15 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#7B1113] focus:ring-1 focus:ring-[#7B1113]"
              >
                <option value="">Select an at-risk student&hellip;</option>
                {activeStudents.map((s) => (
                  <option key={s.student_id} value={s.student_id}>
                    {getSa(s.student_accounts)?.last_name},{" "}
                    {getSa(s.student_accounts)?.given_name} &mdash; Avg{" "}
                    {s.average_grade ?? s.gpa ?? "\u2014"}% (
                    {s.risk_level || "N/A"} risk)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#241012]">
                Intervention Message
              </label>
              <textarea
                value={interventionMsg}
                onChange={(e) => setInterventionMsg(e.target.value)}
                rows={5}
                placeholder="e.g., Hi! We noticed your average dropped below the maintenance grade. Please visit the guidance office to discuss support options..."
                className="w-full rounded-lg border border-[#241012]/15 px-3 py-2 text-xs outline-none focus:border-[#7B1113] focus:ring-1 focus:ring-[#7B1113]"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-lg bg-[#7B1113] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#14532d] disabled:opacity-60"
            >
              {sending ? "Sending..." : "Send intervention"}
            </button>
          </form>
        </div>

        {/* Right: Recent Interventions (faculty_interventions log) */}
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#241012]">
            Sent Interventions
          </h2>
          <p className="mt-1 text-[11px] text-[#6B5458]">
            The latest 15 interventions recorded in the faculty_interventions
            table.
          </p>

          {recentInterventions.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon="&#128172;"
                title="No interventions sent yet"
                hint="Interventions you send to at-risk scholars will appear here."
              />
            </div>
          ) : (
            <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto pr-1">
              {recentInterventions.map((msg) => (
                <li
                  key={msg.intervention_id}
                  className="rounded-xl border border-[#241012]/[0.06] bg-[#FAF7F5] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#241012]">
                      {getSa(msg.student_accounts)?.last_name},{" "}
                      {getSa(msg.student_accounts)?.given_name}
                    </p>
                    <span className="text-[10px] text-[#8B7376]">
                      {formatDateTime(msg.intervention_date)}
                    </span>
                  </div>
                  <div className="mt-1">
                    <Badge className="border-red-200 bg-red-100 text-red-700">
                      {msg.title || "Academic Intervention"}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#6B5458]">
                    {msg.message}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
