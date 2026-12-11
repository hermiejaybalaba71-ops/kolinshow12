"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/utils";
import { STATUS_STYLES } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

interface Alert {
  warning_id: number;
  student_id: number;
  status: string;
  risk_level?: string;
  warning_message?: string;
  average_grade?: number;
  gpa?: number;
  grading_period?: string;
  grade_source?: string;
  intervention_status?: string;
  warning_date: string;
  student_accounts?: {
    given_name: string;
    last_name: string;
    student_number: string;
    program_name: string;
    year_level: string;
  };
}

/* GWA/GPA (1.00-5.00, lower is better) is NEVER shown as a percentage.
   Percentage is derived: ((5 - GWA) / 4) * 100 - the same conversion the
   93% early-warning rule uses, so this page matches the Faculty view. */
function percentLabel(a: Alert): string {
  if (typeof a.average_grade === "number" && Number.isFinite(a.average_grade)) {
    return a.average_grade.toFixed(1);
  }
  if (typeof a.gpa === "number" && Number.isFinite(a.gpa)) {
    return (((5 - a.gpa) / 4) * 100).toFixed(1);
  }
  return "\u2014";
}
function gwaLabel(a: Alert): string {
  return typeof a.gpa === "number" && Number.isFinite(a.gpa)
    ? a.gpa.toFixed(2)
    : "\u2014";
}

export default function AdminAlertsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState("");
  const [alerts, setAlerts] = useState<Alert[]>([]);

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
      if (meData.role !== "Admin") {
        setFatalError("Administrator access is required.");
        setLoading(false);
        return;
      }

      const { data, error } = await sb
        .from("early_warning_alerts")
        .select(
          "*, student_accounts(given_name, last_name, student_number, program_name, year_level)"
        )
        .order("warning_date", { ascending: false });

      if (!error) setAlerts(data || []);
      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router]);

  if (loading) return <Spinner label="Loading early warning alerts..." color="maroon" />;

  if (fatalError) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-sm text-center">
          <p className="text-4xl">&#128683;</p>
          <h1 className="mt-3 text-lg font-bold text-[#241012]">{fatalError}</h1>
          <Link
            href="/admin"
            className="mt-5 inline-block rounded-lg bg-[#7B1113] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#540111]"
          >
            Back to dashboard
          </Link>
        </div>
      </main>
    );
  }

  const activeAlerts = alerts.filter((a) => a.status === "Active");
  const resolvedAlerts = alerts.filter((a) => a.status === "Resolved");

  return (
    <div className="space-y-2">
      <div>
        <h1 className="text-xl font-bold text-[#241012]">Early Warning Alerts</h1>
        <p className="mt-1 text-[11px] leading-snug text-[#6B5458]">
          Every alert recorded by the Faculty early-warning scan, in one place. This page is{" "}
          <strong>read-only</strong>: the Administrator monitors <strong>Active</strong> and{" "}
          <strong>Resolved</strong> alerts. Resolution is automatic &mdash; the simulated GPA scan
          marks an alert <strong>Resolved</strong> once the student is back at or above the
          maintaining grade. Sending the intervention stays in the Faculty process.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-2.5 shadow-sm">
          <p className="text-lg font-bold text-[#7B1113]">{alerts.length}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-[#8B7376]">Total alerts</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 shadow-sm">
          <p className="text-lg font-bold text-red-700">{activeAlerts.length}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-red-700/70">Active</p>
        </div>
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-2.5 shadow-sm">
          <p className="text-lg font-bold text-green-700">{resolvedAlerts.length}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-[#8B7376]">Resolved</p>
        </div>
      </div>

      {alerts.length === 0 ? (
        <EmptyState
          icon="&#9989;"
          title="No early-warning alerts"
          hint="No student has fallen below the required maintaining grade yet. Alerts appear here after the Faculty runs the early-warning scan."
        />
      ) : (
        <>
          {activeAlerts.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#241012]">
                Active Alerts ({activeAlerts.length})
              </h2>
              {activeAlerts.map((alert) => (
                <div
                  key={alert.warning_id}
                  className="rounded-xl border border-red-200 bg-red-50 p-2.5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#241012]">
                      {alert.student_accounts?.last_name},{" "}
                      {alert.student_accounts?.given_name}
                      <span className="ml-1 font-normal text-[#8B7376]">
                        ({alert.student_accounts?.student_number})
                      </span>
                    </p>
                    <Badge className={STATUS_STYLES["Active"] || ""}>Active</Badge>
                    {alert.risk_level && (
                      <Badge className="border-red-200 bg-red-100 text-red-700">
                        {alert.risk_level} risk
                      </Badge>
                    )}
                    <span className="ml-auto text-[10px] text-[#8B7376]">
                      {formatDateTime(alert.warning_date)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#6B5458]">
                    {alert.warning_message || "Below the required maintaining grade."}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                    <span className="font-bold text-red-700">
                      {alert.grading_period || "Prelim"} average: {percentLabel(alert)}%
                    </span>
                    <span className="text-[#6B5458]">
                      GWA {gwaLabel(alert)} (1.00&ndash;5.00) &rarr; {percentLabel(alert)}%{" "}
                      &middot; rule: below 93%
                    </span>
                    {alert.intervention_status && (
                      <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                        Intervention: {alert.intervention_status}
                      </Badge>
                    )}
                    {alert.student_accounts?.program_name && (
                      <span className="text-[#8B7376]">
                        {alert.student_accounts.program_name} &middot;{" "}
                        {alert.student_accounts.year_level}
                      </span>
                    )}
                  </div>
                  {alert.grade_source && (
                    <p className="mt-1 text-[10px] text-[#8B7376]">
                      Grade source: {alert.grade_source} &mdash; rule-based early warning, not ML.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {resolvedAlerts.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#241012]">
                Resolved ({resolvedAlerts.length})
              </h2>
              {resolvedAlerts.map((alert) => (
                <div
                  key={alert.warning_id}
                  className="rounded-xl border border-[#241012]/[0.06] bg-white p-2.5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#241012]">
                      {alert.student_accounts?.last_name},{" "}
                      {alert.student_accounts?.given_name}
                      <span className="ml-1 font-normal text-[#8B7376]">
                        ({alert.student_accounts?.student_number})
                      </span>
                    </p>
                    <Badge className={STATUS_STYLES["Resolved"] || ""}>Resolved</Badge>
                    {alert.risk_level && (
                      <Badge className="border-[#241012]/[0.06] bg-[#F3EEEB] text-[#6B5458]">
                        {alert.risk_level} risk
                      </Badge>
                    )}
                    <span className="ml-auto text-[10px] text-[#8B7376]">
                      {formatDateTime(alert.warning_date)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#6B5458]">
                    {alert.warning_message || "Below the required maintaining grade."}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                    <span className="font-bold text-green-700">
                      {alert.grading_period || "Prelim"} average: {percentLabel(alert)}%
                    </span>
                    <span className="text-[#6B5458]">
                      GWA {gwaLabel(alert)} (1.00&ndash;5.00) &rarr; {percentLabel(alert)}%{" "}
                      &middot; rule: below 93%
                    </span>
                    {alert.student_accounts?.program_name && (
                      <span className="text-[#8B7376]">
                        {alert.student_accounts.program_name} &middot;{" "}
                        {alert.student_accounts.year_level}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
