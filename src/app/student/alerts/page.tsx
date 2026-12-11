"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/utils";
import { STATUS_STYLES } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

interface EarlyWarningAlert {
  warning_id: number;
  student_id: number;
  status: string;
  risk_level?: string;
  warning_message?: string;
  gpa?: number;
  average_grade?: number;
  grading_period?: string;
  grade_source?: string;
  intervention_status?: string;
  warning_date: string;
  student_accounts?: {
    given_name?: string;
    last_name?: string;
    student_number?: string;
  };
}

interface InterventionRecord {
  intervention_id: number;
  warning_id?: number | null;
  message: string;
  intervention_date: string;
}

/* Keep GWA (1.00-5.00) separate from the derived percentage. */
function percentOf(a: EarlyWarningAlert): string {
  if (typeof a.average_grade === "number" && Number.isFinite(a.average_grade)) {
    return a.average_grade.toFixed(1);
  }
  if (typeof a.gpa === "number" && Number.isFinite(a.gpa)) {
    return (((5 - a.gpa) / 4) * 100).toFixed(1);
  }
  return "\u2014";
}
function gwaOf(a: EarlyWarningAlert): string {
  return typeof a.gpa === "number" && Number.isFinite(a.gpa)
    ? a.gpa.toFixed(2)
    : "\u2014";
}

export default function AlertsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<EarlyWarningAlert[]>([]);
  const [interventions, setInterventions] = useState<InterventionRecord[]>([]);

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

      const studentId = accountQuery.data.student_id;

      const [alertRes, interventionRes] = await Promise.all([
        sb
          .from("early_warning_alerts")
          .select("*, student_accounts(given_name, last_name, student_number)")
          .eq("student_id", studentId)
          .order("warning_date", { ascending: false }),
        sb
          .from("faculty_interventions")
          .select("intervention_id, warning_id, message, intervention_date")
          .eq("student_id", studentId)
          .order("intervention_date", { ascending: false }),
      ]);

      if (!alertRes.error && alertRes.data) {
        setAlerts(alertRes.data);
      }
      if (!interventionRes.error && interventionRes.data) {
        setInterventions(interventionRes.data);
      }

      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router]);

  if (loading) {
    return <Spinner label="Loading alerts..." />;
  }

  const activeAlerts = alerts.filter((a) => a.status === "Active");
  const resolvedAlerts = alerts.filter((a) => a.status === "Resolved");

  // Interventions trace back to the warning that triggered them; a record
  // without a warning link still shows under the student's newest alert.
  function interventionsFor(alert: EarlyWarningAlert): InterventionRecord[] {
    const linked = interventions.filter((i) => i.warning_id === alert.warning_id);
    if (linked.length) return linked;
    return alerts[0]?.warning_id === alert.warning_id
      ? interventions.filter((i) => !i.warning_id)
      : [];
  }

  function renderIntervention(alert: EarlyWarningAlert) {
    const list = interventionsFor(alert);
    if (!list.length) return null;
    return (
      <div className="mt-3 rounded-lg border border-[#7B1113]/20 bg-[#7B1113]/5 p-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[#7B1113]">
          Faculty intervention
        </p>
        {list.map((item) => (
          <div key={item.intervention_id} className="mt-1.5">
            <p className="text-xs text-[#241012]">{item.message}</p>
            <p className="mt-1 text-[10px] text-[#8B7376]">
              {formatDateTime(item.intervention_date)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-[#241012]">Early Warning Alerts</h1>
      <p className="mt-1 text-xs text-[#6B5458]">
        Alerts use only the GPA stored in the <strong>simulated Registrar database</strong> (1.00&ndash;5.00 scale). It is converted with <strong>((5 &minus; GPA) / 4) &times; 100</strong>; a result below <strong>93%</strong> (GPA worse than 1.28) triggers an alert before final grades are posted. There are no faculty-encoded grades or projected periods.
      </p>

      {alerts.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon="✅"
            title="No alerts"
            hint="You have no early warning alerts. Your academic standing is on track."
          />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {activeAlerts.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-[#241012]">Active Alerts</h2>
              <div className="mt-3 space-y-3">
                {activeAlerts.map((alert) => (
                  <div
                    key={alert.warning_id}
                    className="rounded-xl border border-red-200 bg-red-50 p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={STATUS_STYLES["Active"] || ""}>
                        {alert.status}
                      </Badge>
                      {alert.risk_level && (
                        <span className="text-xs font-bold text-red-700">
                          Risk: {alert.risk_level}
                        </span>
                      )}
                      <span className="ml-auto text-[11px] text-[#6B5458]">
                        {formatDateTime(alert.warning_date)}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-[#241012]">{alert.warning_message}</p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6B5458]">
                      <span>
                        {alert.grading_period || "Prelim"} average: <strong>{percentOf(alert)}%</strong>
                      </span>
                      <span>
                        GWA <strong>{gwaOf(alert)}</strong> (1.00&ndash;5.00) &rarr; {percentOf(alert)}% &middot; rule: below 93%
                      </span>
                      {alert.intervention_status && (
                        <span>Intervention: <strong>{alert.intervention_status}</strong></span>
                      )}
                    </div>
                    {alert.grade_source && (
                      <p className="mt-1 text-[10px] text-[#8B7376]">Grade source: {alert.grade_source}</p>
                    )}
                    {alert.student_accounts && (
                      <p className="mt-2 text-[11px] text-[#6B5458]">
                        Student: {alert.student_accounts.given_name}{" "}
                        {alert.student_accounts.last_name}
                        {alert.student_accounts.student_number
                          ? ` (${alert.student_accounts.student_number})`
                          : ""}
                      </p>
                    )}
                    {renderIntervention(alert)}
                  </div>
                ))}
              </div>
            </section>
          )}

          {resolvedAlerts.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-[#241012]">Resolved Alerts</h2>
              <div className="mt-3 space-y-3">
                {resolvedAlerts.map((alert) => (
                  <div
                    key={alert.warning_id}
                    className="rounded-xl border border-[#241012]/[0.06] bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={STATUS_STYLES["Resolved"] || ""}>
                        {alert.status}
                      </Badge>
                      {alert.risk_level && (
                        <span className="text-xs text-[#6B5458]">
                          Risk: {alert.risk_level}
                        </span>
                      )}
                      <span className="ml-auto text-[11px] text-[#8B7376]">
                        {formatDateTime(alert.warning_date)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#6B5458]">{alert.warning_message}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6B5458]">
                      <span>
                        {alert.grading_period || "Prelim"} average: <strong>{percentOf(alert)}%</strong>
                      </span>
                      <span>
                        GWA <strong>{gwaOf(alert)}</strong> (1.00&ndash;5.00) &rarr; {percentOf(alert)}% &middot; rule: below 93%
                      </span>
                      {alert.intervention_status && (
                        <span>Intervention: <strong>{alert.intervention_status}</strong></span>
                      )}
                    </div>
                    {alert.student_accounts && (
                      <p className="mt-2 text-[11px] text-[#8B7376]">
                        Student: {alert.student_accounts.given_name}{" "}
                        {alert.student_accounts.last_name}
                        {alert.student_accounts.student_number
                          ? ` (${alert.student_accounts.student_number})`
                          : ""}
                      </p>
                    )}
                    {renderIntervention(alert)}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
