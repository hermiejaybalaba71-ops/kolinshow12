import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { resolveRegistrarClient } from "@/lib/supabase/registrar";
import { notifyOnce } from "@/lib/notifications";
import {
  MAINTAINING_GRADE_PCT,
  MAX_MAINTAINING_GWA,
  SIMULATED_GPA_SOURCE,
  gwaToPercentage,
  isBelowMaintainingGrade,
  round2,
} from "@/lib/maintaining-grade";

export const runtime = "nodejs";

/* ------------------------------------------------------------------ *
 * Early warning is rule-based and intentionally EARLY.
 *
 * The ONLY grade source is the GPA stored in the simulated database
 * (registrar_student_gpa.gpa, Philippine 1.00-5.00 scale, lower is better).
 * There are no faculty-encoded grades and no projected period grades.
 *
 * The 93% is a PERCENTAGE, not a GPA:
 *     percentage = ((5 - GPA) / 4) x 100
 * A student is flagged when that percentage is below 93, i.e. the GPA is
 * worse than 1.28. The alert is created/ refreshed before final grades are
 * posted so intervention can happen early. This is NOT the Random Forest;
 * Random Forest is used only for financial-need ranking.
 * ------------------------------------------------------------------ */

type GpaRow = {
  gpa: number | string | null;
  grading_period?: string | null;
};

function cookieName() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const match = url.match(/https?:\/\/([^./]+)/);
  return `sb-${match ? match[1] : "xflsxzmniseetvkrddmj"}-auth-token`;
}

function getToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7);
  const cookie = req.headers.get("cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === cookieName()) {
      try {
        const raw = decodeURIComponent(rest.join("="));
        const parsed = JSON.parse(raw);
        if (parsed?.access_token) return parsed.access_token;
      } catch {
        return rest.join("=");
      }
    }
  }
  return null;
}

async function assertFaculty(req: Request) {
  const token = getToken(req);
  if (!token) return "Not authenticated.";

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const svc = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await svc.auth.getUser();
  if (error || !data.user) return "Session expired. Please log in again.";

  const { data: row, error: roleErr } = await svc
    .from("users")
    .select("role")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (roleErr) return "Could not verify your role.";
  if (!row || (row.role !== "Faculty" && row.role !== "Admin")) {
    return "Faculty access is required.";
  }
  return true;
}

function warningMessage(gwa: number, percentage: number) {
  return (
    `Simulated database GPA ${gwa.toFixed(2)} on the 1.00–5.00 scale converts to ` +
    `${percentage.toFixed(1)}% using ((5 − GPA) / 4) × 100, which is below the ` +
    `${MAINTAINING_GRADE_PCT}% CHED maintaining-grade requirement ` +
    `(GPA must be ${MAX_MAINTAINING_GWA.toFixed(2)} or better). ` +
    `Source: ${SIMULATED_GPA_SOURCE}. ` +
    "Early intervention is recommended before final grades are posted; " +
    "applications to CHED programs requiring the 93% maintaining grade are blocked while this alert is active."
  );
}

export async function POST(req: Request) {
  try {
    const auth = await assertFaculty(req);
    if (auth !== true) {
      return NextResponse.json({ error: auth }, { status: 401 });
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return NextResponse.json(
        { error: "Server is missing SUPABASE_SERVICE_ROLE_KEY." },
        { status: 500 }
      );
    }

    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: students, error: stErr } = await sb
      .from("student_accounts")
      .select("student_id, student_number")
      .eq("registration_status", "Verified");

    if (stErr) {
      return NextResponse.json({ error: stErr.message }, { status: 500 });
    }
    if (!students?.length) {
      return NextResponse.json({
        created: 0,
        updated: 0,
        resolved: 0,
        notified: 0,
        scanned: 0,
        grade_source: SIMULATED_GPA_SOURCE,
        maintaining_grade_pct: MAINTAINING_GRADE_PCT,
        message: "No verified students found.",
      });
    }

    const registrar = await resolveRegistrarClient();
    let alertsCreated = 0;
    let alertsUpdated = 0;
    let alertsResolved = 0;
    let studentsNotified = 0;
    let scanned = 0;

    for (const student of students) {
      if (!student.student_number) continue;

      const { data: regStudent } = await registrar
        .from("registrar_students")
        .select("student_id")
        .eq("student_number", student.student_number)
        .maybeSingle();
      if (!regStudent) continue;

      /* ---- Read the GPA from the simulated database only ---- */
      const { data: gpaRow } = await registrar
        .from("registrar_student_gpa")
        .select("gpa, grading_period")
        .eq("student_id", regStudent.student_id)
        .order("computed_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const rawGwa = Number((gpaRow as GpaRow | null)?.gpa);
      if (!Number.isFinite(rawGwa) || rawGwa < 1 || rawGwa > 5) continue;
      // Store and display the same rounded GPA used by the percentage rule.
      const gwa = round2(rawGwa);
      scanned++;

      const percentage = round2(gwaToPercentage(gwa));
      if (!isBelowMaintainingGrade(gwa)) {
        /* The simulated GPA is back at/above the maintaining grade: resolve any
           Active alert automatically. No admin/faculty manual "Mark Resolved". */
        const { data: resolvedRows, error: resolveErr } = await sb
          .from("early_warning_alerts")
          .update({ status: "Resolved" })
          .eq("student_id", student.student_id)
          .eq("status", "Active")
          .select("warning_id");
        if (!resolveErr) alertsResolved += resolvedRows?.length ?? 0;
        continue;
      }

      const gradingPeriod = (gpaRow as GpaRow)?.grading_period || "Prelim";
      const riskLevel =
        percentage < 80 ? "High" : percentage < 90 ? "Medium" : "Low";
      const message = warningMessage(gwa, percentage);

      const { data: existing } = await sb
        .from("early_warning_alerts")
        .select("warning_id")
        .eq("student_id", student.student_id)
        .eq("status", "Active")
        .maybeSingle();

      const richFields = {
        warning_message: message,
        risk_level: riskLevel,
        gpa: round2(gwa),
        average_grade: percentage,
      };
      const extraFields = {
        grade_source: SIMULATED_GPA_SOURCE,
        grading_period: gradingPeriod,
        projected_final_grade: null,
      };

      if (existing) {
        // Refresh the GPA-based alert instead of duplicating it. Fall back to
        // the legacy columns if the alert DDL has not been applied. Keep the
        // existing intervention_status so a re-scan never erases "Sent".
        let upd = await sb
          .from("early_warning_alerts")
          .update({ ...richFields, ...extraFields })
          .eq("warning_id", existing.warning_id);
        if (upd.error) {
          upd = await sb
            .from("early_warning_alerts")
            .update(richFields)
            .eq("warning_id", existing.warning_id);
        }
        if (!upd.error) alertsUpdated++;
        continue;
      }

      const rich = {
        student_id: student.student_id,
        status: "Active",
        ...richFields,
        ...extraFields,
        intervention_status: "Pending",
      };
      let ins = await sb.from("early_warning_alerts").insert(rich);
      if (ins.error) {
        ins = await sb.from("early_warning_alerts").insert({
          student_id: student.student_id,
          status: "Active",
          ...richFields,
        });
      }
      if (ins.error) {
        return NextResponse.json({ error: ins.error.message }, { status: 500 });
      }
      alertsCreated++;

      // Dedupe-safe: repeated scans refresh the same warning row instead of
      // creating a duplicate every time the faculty runs a scan.
      const { ok: notifiedOk } = await notifyOnce(sb, {
        studentId: student.student_id,
        title: `Early Warning - Below ${MAINTAINING_GRADE_PCT}% Maintaining Grade`,
        notificationType: "Warning",
      });
      if (notifiedOk) studentsNotified++;
    }

    const message =
      alertsCreated || alertsUpdated || alertsResolved
        ? `Scan complete from the simulated database GPA (1.00–5.00 converted to percentage). ${alertsCreated} new alert(s), ${alertsUpdated} refreshed alert(s), ${alertsResolved} auto-resolved alert(s) — ${studentsNotified} student(s) notified.`
        : `Scan complete from the simulated database GPA. ${scanned} student(s) checked — all are at or above the ${MAINTAINING_GRADE_PCT}% maintaining-grade percentage (GPA ${MAX_MAINTAINING_GWA.toFixed(2)} or better).`;

    return NextResponse.json({
      created: alertsCreated,
      updated: alertsUpdated,
      resolved: alertsResolved,
      notified: studentsNotified,
      scanned,
      grade_source: SIMULATED_GPA_SOURCE,
      maintaining_grade_pct: MAINTAINING_GRADE_PCT,
      message,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Scan failed." },
      { status: 500 }
    );
  }
}
