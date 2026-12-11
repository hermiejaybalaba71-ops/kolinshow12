"use client";

import toast from "react-hot-toast";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";
import { formatDateTime, downloadCsv } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { ImportedSheet } from "@/components/import/imported-sheet";

interface ScholarshipApproval {
  approval_id: number;
  application_id: number;
  approval_date?: string;
  approval_status: string;
  validation_status?: string;
  approved_by_user?: { username: string; role: string } | null;
}

interface ScholarshipApplication {
  application_id: number;
  student_id: number;
  application_date: string;
  application_status: string;
  scholarship_programs?: { scholarship_name: string };
  student_accounts?: { given_name: string; last_name: string; student_number: string; program_name: string };
}

/**
 * Administrator process 7.0 - Approved Scholars (read-only).
 *
 * This page only shows the scholars that CHED already approved. The
 * Registrar validation action lives in the separate process 8.0 page
 * (/admin/validation), so approval and validation never overlap.
 */
export default function ApprovedScholarsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [approvals, setApprovals] = useState<ScholarshipApproval[]>([]);
  const [applications, setApplications] = useState<ScholarshipApplication[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let ignore = false;
    async function startFetching() {
      const sb = getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { router.push("/login"); return; }

      const [apprQ, appsQ] = await Promise.all([
        sb
          .from("scholarship_approval")
          .select("*, approved_by_user:users!approved_by(username, role)")
          .order("approval_date", { ascending: false }),
        sb
          .from("scholarship_applications")
          .select("*, scholarship_programs(scholarship_name), student_accounts(given_name, last_name, student_number, program_name)")
          .eq("application_status", "Approved"),
      ]);

      if (!apprQ.error) setApprovals(apprQ.data || []);
      if (!appsQ.error) setApplications(appsQ.data || []);
      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router]);

  function getApp(appId: number) {
    return applications.find((a) => a.application_id === appId);
  }

  const approvedEntries = approvals.filter(
    (a) => a.approval_status === "Approved" && getApp(a.application_id) && a.approved_by_user?.role === "CHED"
  );

  const validatedCount = approvedEntries.filter((a) => a.validation_status === "Validated").length;
  const notValidatedCount = approvedEntries.length - validatedCount;

  function exportCsv() {
    if (!approvedEntries.length) return;
    downloadCsv(
      "approved-scholars.csv",
      approvedEntries.map((a) => {
        const app = getApp(a.application_id);
        return {
          student: app?.student_accounts ? `${app.student_accounts.last_name}, ${app.student_accounts.given_name}` : "",
          student_number: app?.student_accounts?.student_number ?? "",
          program: app?.student_accounts?.program_name ?? "",
          scholarship: app?.scholarship_programs?.scholarship_name ?? "",
          application_date: app ? formatDateTime(app.application_date) : "",
          approval_date: a.approval_date ? formatDateTime(a.approval_date) : "",
          approval_status: a.approval_status,
          validation_status: a.validation_status ?? "Not Validated",
        };
      })
    );
    setMessage(`Exported ${approvedEntries.length} approved scholar(s) as CSV.`);
    toast.success(`Exported ${approvedEntries.length} approved scholar(s) as CSV.`);
  }

  if (loading) return <Spinner label="Loading approved scholars..." color="maroon" />;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#241012]">Approved Scholars List</h1>
          <p className="mt-1 text-xs text-[#8B7376]">
            Scholars approved by CHED. This process is read-only; validation against the Registrar is a separate process.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            href="/admin/validation"
            className="rounded-xl bg-[#7B1113] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#540111]"
          >
            Go to Validation &rarr;
          </Link>
          <button
            onClick={exportCsv}
            disabled={!approvedEntries.length}
            className="rounded-xl border border-[#7B1113]/30 px-4 py-2.5 text-xs font-bold text-[#7B1113] transition hover:bg-[#7B1113]/5 disabled:opacity-40"
          >
            &#11015; Export CSV
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-[#7B1113]/20 bg-white px-3 py-2 text-xs font-medium text-[#7B1113] shadow-sm">
          {message}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-[#241012]/[0.06] bg-white px-3 py-2 shadow-sm">
          <p className="text-lg font-bold text-[#241012]">{approvedEntries.length}</p>
          <p className="text-[10px] uppercase tracking-wide text-[#8B7376]">Approved by CHED</p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 shadow-sm">
          <p className="text-lg font-bold text-green-700">{validatedCount}</p>
          <p className="text-[10px] uppercase tracking-wide text-green-700">Validated</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 shadow-sm">
          <p className="text-lg font-bold text-amber-700">{notValidatedCount}</p>
          <p className="text-[10px] uppercase tracking-wide text-amber-700">Not Validated</p>
        </div>
      </div>

      <ImportedSheet
        prefer="year"
        scope="approvals"
        emoji="📋"
        compact
        title="Imported approval list"
        hint="Upload a CSV / Excel file of approved scholars - every row and column is read and shown below, grouped by school year. The file is saved on the server, so it is still here after a refresh."
      />

      {approvedEntries.length === 0 ? (
        <EmptyState
          icon="&#9989;"
          title="No CHED-approved scholars yet"
          hint="Once CHED approves applications, they appear here. Go to Validation to check them against the Registrar."
        />
      ) : (
        <div className="space-y-2">
          {approvedEntries.map((appr) => {
            const app = getApp(appr.application_id);
            const isValidated = appr.validation_status === "Validated";

            return (
              <div key={appr.approval_id} className="rounded-xl border border-[#241012]/[0.06] bg-white p-3 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#7B1113]/10 text-sm font-bold text-[#7B1113]">
                      {app?.student_accounts?.given_name?.[0] || "S"}{app?.student_accounts?.last_name?.[0] || ""}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#241012]">
                          {app?.student_accounts?.last_name}, {app?.student_accounts?.given_name}
                          <span className="font-normal text-[#8B7376]"> ({app?.student_accounts?.student_number || "\u2014"})</span>
                        </p>
                        <Badge className="border-blue-200 bg-[#7B1113]/[0.06] text-[#7B1113]">Approved by CHED</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[#7B1113]">{app?.scholarship_programs?.scholarship_name || "\u2014"}</p>
                      <p className="text-[11px] text-[#8B7376]">
                        {app?.student_accounts?.program_name || "\u2014"} &middot; Approved {formatDateTime(appr.approval_date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:flex-none">
                    <Badge className="border-green-200 bg-green-50 text-green-700">{appr.approval_status}</Badge>
                    {isValidated ? (
                      <Badge className="border-green-200 bg-green-50 text-green-700">&#10003; Validated</Badge>
                    ) : (
                      <Badge className="border-amber-200 bg-amber-50 text-amber-700">{appr.validation_status || "Not Validated"}</Badge>
                    )}
                    <Link
                      href="/admin/validation"
                      className="rounded-lg border border-green-300 px-3 py-1.5 text-[11px] font-bold text-green-700 transition hover:bg-green-50"
                    >
                      {isValidated ? "View validation" : "Validate"}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
