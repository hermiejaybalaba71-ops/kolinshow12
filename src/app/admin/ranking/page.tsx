"use client";
import toast from "react-hot-toast";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, authHeaders } from "@/lib/supabase/browser";
import { downloadCsv } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

const PIPELINE_API = "/api/ml/ocr-rank";

/** The legacy app stored every proof in itr_file, so proof_type decides the label. */
function barangayProof(category?: string | null, proofType?: string | null, documentType?: string | null) {
  return (
    category === "barangay_indigency" ||
    /barangay|indigen/i.test(`${proofType ?? ""} ${documentType ?? ""}`)
  );
}

function proofOcrLabel(category?: string | null, proofType?: string | null, documentType?: string | null) {
  return barangayProof(category, proofType, documentType) ? "Barangay Indigency OCR" : "ITR OCR";
}

function proofNameLabel(category?: string | null, proofType?: string | null, documentType?: string | null) {
  return barangayProof(category, proofType, documentType) ? "Name on certificate" : "ITR name (Item 8)";
}

function incomeSourceLabel(source?: string | null) {
  if (source === "ocr_barangay_indigency") return "Barangay OCR";
  if (source === "ocr_itr") return "ITR OCR";
  return source ? source.replace(/_/g, " ") : "\u2014";
}

interface Applicant {
  application_id: number;
  student_name: string;
  student_number: string;
  scholarship: string;
  program: string | null;
  annual_income_family: number | null;
  itr_path: string | null;
  // ITR Page 2 (BIR 1701-MS back page) - the income figures live there, so
  // the OCR scan falls back to it when Page 1 yields no income.
  itr_path_p2: string | null;
  barangay_path?: string | null;
  barangay_bucket?: "barangay-documents" | "support-documents" | null;
  // application_data.proof_type - ITR / Barangay Certificate of Indigency.
  proof_type?: string | null;
  year_level: string | null;
  sex: string | null;
  shs_gwa: number | null;
  college_gpa: number | null;
  // Household members (declared on the Apply form) -> per-capita income,
  // the feature that lets the model separate equal incomes by household size.
  family_size?: number | null;
  hasItr: boolean;
  // statutory priority data (same fields the historical preprocessing derives)
  disability?: string | null;
  indigenous_people_group?: string | null;
  solo_parent?: number | null;
  first_gen?: number | null;
  is_4ps?: number | null;
  birthdate?: string | null;
  age?: number | null;
}

interface ChedForm {
  ched_form_id: number;
  application_id: number;
  student_id?: string;
  last_name?: string;
  given_name?: string;
  middle_name?: string;
  ext_name?: string;
  sex?: string;
  birthdate?: string;
  complete_program_name?: string;
  year_level?: string;
  father_name?: string;
  mother_name?: string;
  street_barangay?: string;
  zipcode?: string;
  disability?: string;
  contact_number?: string;
  email_address?: string;
  indigenous_people_group?: string;
  income_tax_return?: string;
  income_tax_return_p2?: string;
  barangay_indigency_path?: string;
  annual_income_family?: number;
  shs_gwa?: number;
  college_gpa?: number;
  created_at?: string;
  scholarship_applications?: {
    application_id: number;
    application_status?: string;
    application_date?: string;
    scholarship_id?: number | null;
    application_data?: { itr_file?: string | null; itr_file_p2?: string | null; proof_type?: string | null } | null;
    scholarship_programs?: { scholarship_name: string } | { scholarship_name: string }[];
    student_accounts?: {
      last_name?: string;
      given_name?: string;
      middle_name?: string;
      ext_name?: string;
      student_number?: string;
      program_name?: string;
      year_level?: string;
      sex?: string;
      birthdate?: string;
      registration_status?: string;
    } | {
      last_name?: string;
      given_name?: string;
      middle_name?: string;
      ext_name?: string;
      student_number?: string;
      program_name?: string;
      year_level?: string;
      sex?: string;
      birthdate?: string;
      registration_status?: string;
    }[];
  } | {
    application_id: number;
    application_status?: string;
    application_date?: string;
    scholarship_id?: number | null;
    application_data?: { itr_file?: string | null; itr_file_p2?: string | null; proof_type?: string | null } | null;
    scholarship_programs?: { scholarship_name: string } | { scholarship_name: string }[];
    student_accounts?: {
      last_name?: string;
      given_name?: string;
      middle_name?: string;
      ext_name?: string;
      student_number?: string;
      program_name?: string;
      year_level?: string;
      sex?: string;
      birthdate?: string;
      registration_status?: string;
    } | {
      last_name?: string;
      given_name?: string;
      middle_name?: string;
      ext_name?: string;
      student_number?: string;
      program_name?: string;
      year_level?: string;
      sex?: string;
      birthdate?: string;
      registration_status?: string;
    }[];
  }[];
}

/** Rank-score proof stored in ranking_result.details when the row is saved. */
interface RankDetails {
  rank_score?: number | null;
  priority_score?: number | null;
  income_need_pct?: number | null;
  ocr_match_score?: number | null;
  income_source?: string | null;
  proof_type?: string | null;
  proof_category?: string | null;
  document_type?: string | null;
  ocr_document_status?: string | null;
  itr_name?: string | null;
  itr_name_status?: string | null;
  itr_name_matched_part?: string | null;
  itr_status?: string | null;
}

interface SavedRanking {
  application_id: number;
  ranking_position: number;
  priority_score: number;
  prediction_result: string;
  generated_date: string;
  // OCR / rank-score detail captured when the ranking was executed, so the
  // result survives leaving the page, another browser, or an admin change.
  declared_income?: number | null;
  ocr_income?: number | null;
  ocr_match_pct?: number | null;
  income_used?: number | null;
  income_need_pct?: number | null;
  ocr_match_score?: number | null;
  rank_score?: number | null;
  itr_status?: string | null;
  itr_name?: string | null;
  itr_name_status?: string | null;
  details?: RankDetails | null;
}

function restoreSavedRankings(
  rankings: SavedRanking[],
  forms: ChedForm[],
): RankedRow[] {
  const formByApplication = new Map(forms.map((form) => [form.application_id, form]));

  return rankings.map((ranking) => {
    const form = formByApplication.get(ranking.application_id);
    const application = Array.isArray(form?.scholarship_applications)
      ? form.scholarship_applications[0]
      : form?.scholarship_applications;
    const student = Array.isArray(application?.student_accounts)
      ? application.student_accounts[0]
      : application?.student_accounts;
    const scholarship = Array.isArray(application?.scholarship_programs)
      ? application.scholarship_programs[0]
      : application?.scholarship_programs;
    const declared = numOrNull(ranking.declared_income);
    const ocrIncome = numOrNull(ranking.ocr_income);
    const matchPct = numOrNull(ranking.ocr_match_pct);
    const itrStatus = ranking.itr_status ?? null;
    // Rows saved before the OCR columns existed have no detail - keep the
    // honest "details not saved" marker for those only.
    const hasDetail = ranking.rank_score != null || itrStatus != null;
    return {
      application_id: ranking.application_id,
      student_name: student
        ? `${student.last_name ?? ""}, ${student.given_name ?? ""}`.trim()
        : `Application #${ranking.application_id}`,
      student_number: student?.student_number ?? null,
      scholarship: scholarship?.scholarship_name ?? null,
      scholarship_id: application?.scholarship_id ?? null,
      program: student?.program_name ?? form?.complete_program_name ?? null,
      priority_score: Number(ranking.priority_score) || 0,
      prediction: ranking.prediction_result || "Unclassified",
      declared_income: declared,
      annual_income_family: declared,
      ocr_income: ocrIncome,
      income_used: numOrNull(ranking.income_used),
      income_source: ranking.details?.income_source ?? null,
      proof_type:
        ranking.details?.proof_type ??
        application?.application_data?.proof_type ??
        null,
      proof_category: ranking.details?.proof_category ?? null,
      document_type: ranking.details?.document_type ?? null,
      ocr_document_status: ranking.details?.ocr_document_status ?? null,
      ocr_match_pct: matchPct,
      ocr_match_score: numOrNull(ranking.ocr_match_score),
      income_need_pct: numOrNull(ranking.income_need_pct),
      rank_score: numOrNull(ranking.rank_score),
      ocr_status: hasDetail ? (itrStatus ?? "not_comparable") : "OCR details not saved",
      itr_trust: (itrStatus as RankedRow["itr_trust"]) ?? undefined,
      itr_name: ranking.itr_name ?? ranking.details?.itr_name ?? null,
      itr_name_status:
        ((ranking.itr_name_status ?? ranking.details?.itr_name_status) as RankedRow["itr_name_status"]) ??
        null,
      itr_name_matched_part:
        (ranking.details?.itr_name_matched_part as RankedRow["itr_name_matched_part"]) ?? null,
      financial_need_score: numOrNull(ranking.income_need_pct),
      itr_path: (() => {
        const pt = (application?.application_data?.proof_type ?? ranking.details?.proof_type ?? null) as string | null;
        const isItr = !pt || /itr|income\s*tax\s*return|1701/i.test(pt);
        return isItr ? (form?.income_tax_return ?? application?.application_data?.itr_file ?? null) : null;
      })(),
      itr_path_p2: (() => {
        const pt = (application?.application_data?.proof_type ?? ranking.details?.proof_type ?? null) as string | null;
        const isItr = !pt || /itr|income\s*tax\s*return|1701/i.test(pt);
        return isItr ? (form?.income_tax_return_p2 ?? application?.application_data?.itr_file_p2 ?? null) : null;
      })(),
      year_level: student?.year_level ?? form?.year_level ?? null,
      sex: student?.sex ?? form?.sex ?? null,
      savedResultOnly: !hasDetail,
    };
  });
}

/** Supabase numeric columns arrive as string | number | null. */
function numOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

type ProgramOption = { scholarship_id: number; scholarship_name: string };

/**
 * Which scholarship program does this result row belong to? The id is stamped
 * by the run / restored from the CHED join; older rows only carry the program
 * NAME, so fall back to matching it against the program list.
 */
function resolveProgramId(row: RankedRow, programs: ProgramOption[]): number | null {
  if (row.scholarship_id != null) return row.scholarship_id;
  if (row.scholarship) {
    const hit = programs.find((p) => p.scholarship_name === row.scholarship);
    if (hit) return hit.scholarship_id;
  }
  return null;
}

/**
 * Merge a finished run's rows into the pool of EVERY ranked program: rows of
 * the same applications (and of the same program) are replaced, other
 * programs' results are kept - ranking program B must not wipe program A.
 */
function mergeRankedRows(prev: RankedRow[], next: RankedRow[], programs: ProgramOption[]): RankedRow[] {
  const nextIds = new Set<number>();
  next.forEach((r) => { if (r.application_id != null) nextIds.add(r.application_id); });
  const nextProgramIds = new Set<number>();
  next.forEach((r) => { const id = resolveProgramId(r, programs); if (id != null) nextProgramIds.add(id); });
  const kept = prev.filter((r) => {
    if (r.application_id != null && nextIds.has(r.application_id)) return false;
    const pid = resolveProgramId(r, programs);
    if (pid != null && nextProgramIds.has(pid)) return false;
    return true;
  });
  return [...kept, ...next];
}

/** Pool the OCR document list the same way: same file path = same document. */
function mergeDocs(prev: DocUi[], next: DocUi[]): DocUi[] {
  const paths = new Set(next.map((d) => d.path));
  return [...prev.filter((d) => !paths.has(d.path)), ...next];
}

/**
 * The ranking table in Supabase only stores {application_id, position, score,
 * prediction, date}. Everything else an admin actually looks at - per-document
 * OCR readings, the OCR/scan analytics, the training analytics and the run log
 * - lives only in React state, so leaving this page (or refreshing) threw it
 * away and the rows came back marked "OCR details not saved".
 *
 * This mirrors the finished run into localStorage so the rich state survives
 * navigation. Supabase stays the source of truth for *which* rows are saved;
 * this only re-attaches the detail, and only when it is at least as new as the
 * saved rows (so a ranking saved by another admin still wins).
 */
const SESSION_KEY = "ml-ranking-session-v5";

interface RankingSession {
  savedAt: string;
  programId: number | null;
  ranked: RankedRow[];
  ocrAnalytics: ScanAnalytics | null;
  trainInfo: TrainInfo | null;
  docs: DocUi[];
  logLines: LogLine[];
}

function loadSession(): RankingSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RankingSession;
    if (!parsed || !Array.isArray(parsed.ranked) || !parsed.ranked.length) return null;
    if (typeof parsed.savedAt !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: RankingSession) {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Quota exceeded (private mode / very large run). Retry without the bulky
    // per-document detail so the ranking itself still survives navigation.
    try {
      window.localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ ...session, docs: [], logLines: [] }),
      );
    } catch {
      /* persistence is best-effort - never break a run over it */
    }
  }
}

function clearSession() {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/* ----------------------------------------------------- training row count --
 * "How many rows does my uploaded file have?" - answered by
 * GET /api/ml/training-rows (backend/ml/rows_report.py). That report is
 * strictly aggregate: row count, column names and how many rows carry TOINC /
 * NPCINC. No row values are returned, so no household record ever reaches the
 * browser. Cached per file identity so the count is not recomputed on every
 * render or page load.
 */
interface RowsReport {
  available: boolean;
  file?: string;
  size?: number;
  updated_at?: string;
  sheet?: string;
  rows?: number;
  columns?: number;
  headers?: string[];
  populated?: Record<string, number>;
  trainable_rows?: number;
  required?: string[];
  warnings?: string[];
  error?: string;
}

const ROWS_CACHE_KEY = "ml-training-rows-v1";

function loadRowsCache(): { key: string; report: RowsReport } | null {
  try {
    const raw = window.localStorage.getItem(ROWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key: string; report: RowsReport };
    return parsed && typeof parsed.key === "string" && parsed.report ? parsed : null;
  } catch {
    return null;
  }
}

function saveRowsCache(key: string, report: RowsReport) {
  try {
    window.localStorage.setItem(ROWS_CACHE_KEY, JSON.stringify({ key, report }));
  } catch {
    /* best-effort - the count is re-fetched next time */
  }
}

interface MatchInfo {
  exact_match: boolean;
  align_pct: number;
  diff: number | null;
  status: string;
}

interface DocRecord {
  path: string;
  page_no?: number;
  // Optional second ITR page (BIR 1701-MS Page 2).
  path2?: string | null;
  income_page?: number | null;
  image2?: { width?: number; height?: number; bytes?: number };
  application_id?: number | null;
  student_name?: string | null;
  declared_income?: number | null;
  linked?: boolean;
  ocr_value?: number | null;
  match?: MatchInfo;
  // Item 8 "Taxpayer's Name" read from page 1 and its OR-rule match against
  // the applicant's name (verified / mismatch / not_comparable).
  ocr_name?: string | null;
  name_match?: {
    status?: string | null;
    matched?: boolean;
    matched_part?: string | null;
  } | null;
  confidence?: number;
  ocr_ms?: number;
  line_count?: number;
  method?: string | null;
  variant?: string | null;
  box_thresh?: number | null;
  attempts?: number;
  cached?: boolean;
  skipped?: string | null;
  error?: string | null;
  low_confidence?: boolean;
  anchor?: string | null;
  amount_line?: string | null;
  steps?: string[];
  accuracy_pct?: number | null;
  scan_failure?: boolean;
  income_confidence?: number | null;
  income_used?: number | null;
  income_source?: string | null;
  income_delta?: number | null;
  proof_type?: string | null;
  proof_category?: string | null;
  document_type?: string | null;
  ocr_document_status?: string | null;
  need_score?: number | null;
  image?: { width?: number; height?: number; bytes?: number };
  preview?: Array<{ text: string; score: number }>;
  itr_fields?: Array<{
    field: string;
    label: string;
    kind: "income" | "tax" | "source";
    page: number;
    value: number | string;
    confidence: number;
    method: string;
    anchor?: string | null;
    amount_line?: string | null;
  }>;
}

interface DocUi extends DocRecord {
  index: number;
  total: number;
  status: "queued" | "scanning" | "done" | "error" | "skipped";
}

interface ScanAnalytics {
  documents_in_bucket: number;
  documents_scanned: number;
  skipped_documents: number;
  linked_to_application: number;
  unlinked: number;
  income_detected: number;
  detection_rate_pct: number;
  income_not_detected: number;
  declared_income_available: number;
  scan_failures: number;
  comparable: number;
  exact_matches: number;
  mismatches: number;
  match_rate_pct: number | null;
  avg_align_pct: number | null;
  income_confidence_mean: number | null;
  typed_accuracy_pct?: number | null;
  avg_need_score?: number | null;
  avg_confidence: number | null;
  total_ocr_ms: number;
  engine_load_ms: number;
  engine: Record<string, unknown>;
  scan_seconds: number;
  cache_hits?: number;
  // Ranking coverage: every pending application of the selected program, so
  // the analytics prove that ALL pending applicants were ranked - including
  // the ones without an ITR (ranked last).
  applicants_total?: number;
  applicants_with_itr?: number;
  applicants_without_itr?: number;
}

interface TrainDataset {
  sources: { synthetic: number; csv: number; real: number };
  label_sources?: { observed_npcinc: number; derived_proxy: number };
  target_classes?: { priority: number; not_priority: number };
  priority_flags?: Record<string, number>;
  total: number;
  with_income: number;
  need_mean: number | null;
  income?: { min: number; p25: number; median: number; p75: number; max: number; mean: number };
  histogram?: Array<{ label: string; count: number; pct: number }>;
}

interface TrainInfo {
  n_samples: number;
  n_real: number;
  n_synthetic: number;
  n_csv?: number;
  dataset?: TrainDataset | null;
  // Set when the run scored with a model trained earlier (the Execute Training
  // Data panel's scholarship_rf_model.joblib) instead of refitting locally.
  external?: boolean;
  model_source?: string;
  model_id?: string | null;
  trained_at?: string | null;
  model_params?: {
    max_depth?: number | null;
    min_samples_leaf?: number;
    min_samples_split?: number;
    class_weight?: string;
  };
  persisted?: boolean;
  evaluation?: {
    available: boolean;
    source: string;
    n_test: number;
    n_train: number;
  };
  n_trees: number;
  seed: number;
  feature_columns?: string[];
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  roc_auc: number | null;
  confusion_matrix: number[][] | null;
  r2: number | null;
  rmse: number | null;
  feature_importance: Record<string, number>;
  model_path: string;
  model_size_kb: number;
  train_ms: number;
  // Row accounting of the imported training file: file name, rows read,
  // duplicates removed and rows the forest was actually fitted on.
  import_accounting?: {
    file: string;
    rows_read: number;
    duplicates_removed: number;
    rows_skipped: number;
    rows_trained: number;
    rows_without_income?: number;
  } | null;
  csv_warnings?: string[];
}

interface RankedRow {
  application_id: number | null;
  student_name: string | null;
  student_number: string | null;
  scholarship: string | null;
  // Which SCHOLARSHIP PROGRAM this row was ranked under - the results panel
  // groups every saved run by it so each program's ranking can be shown on
  // its own (chips above the table) instead of only the last run's rows.
  scholarship_id?: number | null;
  program: string | null;
  priority_score: number;
  prediction: string;
  probability?: number;
  declared_income: number | null;
  annual_income_family?: number | null;
  ocr_income: number | null;
  ocr_error?: string | null;
  ocr_scan_failed?: boolean;
  income_used: number | null;
  income_source?: string | null;
  proof_type?: string | null;
  proof_category?: string | null;
  document_type?: string | null;
  ocr_document_status?: string | null;
  income_delta?: number | null;
  ocr_income_differs?: boolean;
  ocr_match_pct: number | null;
  ocr_exact_match?: boolean;
  ocr_status: string;
  itr_trust?: "verified" | "mismatch" | "unverified" | "no_itr" | "manual_alternative";
  itr_verified?: boolean;
  financial_need_score: number | null;
  priority_target?: number;
  // Composite ranking breakdown: rank_score = Random Forest priority_score +
  // income_need_pct (100 = lowest income in this run). ocr_match_score is
  // audit-only (W_OCR = 0.00) - it is displayed, never added to the total.
  rank_score?: number | null;
  income_need_pct?: number | null;
  ocr_match_score?: number | null;
  itr_path: string | null;
  itr_path_p2?: string | null;
  barangay_path?: string | null;
  barangay_bucket?: "barangay-documents" | "support-documents" | null;
  // Item 8 "Taxpayer's Name" read from ITR page 1: the name itself, and the
  // OR-rule verdict against the applicant (family OR given name agreeing is
  // enough; "mismatch" means the ITR belongs to someone else).
  itr_name?: string | null;
  itr_name_status?: "verified" | "mismatch" | "not_comparable" | null;
  itr_name_matched_part?: "both" | "last_name" | "first_name" | null;
  year_level: string | null;
  sex: string | null;
  savedResultOnly?: boolean;
}

interface LogLine {
  t?: number;
  msg: string;
  stderr?: boolean;
}

type Phase = "scanning" | "training" | "ranking" | "saving";

const peso = (value: number | null | undefined) =>
  value == null ? "\u2014" : `\u20B1${Number(value).toLocaleString()}`;

// Values from OCR analytics are already percentages (for example 95.7).
const pct = (value: number | null | undefined, digits = 1) =>
  value == null ? "\u2014" : `${Number(value).toFixed(digits)}%`;

/** Model metrics are fractions (0..1), e.g. 0.9565 -> "95.7%". */
const fpct = (value: number | null | undefined, digits = 1) =>
  value == null ? "\u2014" : `${(Number(value) * 100).toFixed(digits)}%`;

const INCOME_BRACKETS = [
  { min: null, max: 100_000, label: "\u2264100k" },
  { min: 100_000, max: 200_000, label: "100\u2013200k" },
  { min: 200_000, max: 300_000, label: "200\u2013300k" },
  { min: 300_000, max: 400_000, label: "300\u2013400k" },
  { min: 400_000, max: 500_000, label: "400\u2013500k" },
  { min: 500_000, max: null, label: ">500k" },
];

function incomeDistribution(values: Array<number | null | undefined>) {
  const amounts = values.filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0,
  );
  return INCOME_BRACKETS.map((bracket) => {
    const count = amounts.filter(
      (value) =>
        (bracket.min == null || value > bracket.min) &&
        (bracket.max == null || value <= bracket.max),
    ).length;
    return {
      ...bracket,
      count,
      pct: amounts.length ? (count / amounts.length) * 100 : 0,
    };
  });
}

export default function MLRankingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [chedForms, setChedForms] = useState<ChedForm[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [programs, setPrograms] = useState<{ scholarship_id: number; scholarship_name: string; status?: string }[]>([]);
  const [pendingByProgram, setPendingByProgram] = useState<Record<number, number>>({});
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null);
  // Which program's ranking the RESULTS panel is showing (the clickable chips
  // above the table). Independent of the Step 1 dropdown, which only picks the
  // program the NEXT run will scan + rank.
  const [displayProgramId, setDisplayProgramId] = useState<number | null>(null);
  const [deleteProgramId, setDeleteProgramId] = useState<number | null>(null);

  const [busy, setBusy] = useState<null | "scan" | "rank" | "train">(null);
  const [progressVisible, setProgressVisible] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [savedBusy, setSavedBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("scanning");
  const [elapsed, setElapsed] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [docs, setDocs] = useState<DocUi[]>([]);
  const [logLines, setLogLines] = useState<LogLine[]>([]);
  const [ocrAnalytics, setOcrAnalytics] = useState<ScanAnalytics | null>(null);
  const [ocrAnalyticsProgramId, setOcrAnalyticsProgramId] = useState<number | null>(null);
  const [trainInfo, setTrainInfo] = useState<TrainInfo | null>(null);
  const [ranked, setRanked] = useState<RankedRow[]>([]);
  const [savedRankings, setSavedRankings] = useState<SavedRanking[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [histFile, setHistFile] = useState<{ name: string; size: number; updated_at?: string } | null>(null);
  // Row report for that file: how many rows it has, and whether TOINC/NPCINC
  // are on every row - counts only, never the data itself.
  const [rowsInfo, setRowsInfo] = useState<RowsReport | null>(null);
  const [rowsBusy, setRowsBusy] = useState(false);
  const [rowsError, setRowsError] = useState("");
  const [histBusy, setHistBusy] = useState(false);
  const [histError, setHistError] = useState("");
  const histInputRef = useRef<HTMLInputElement | null>(null);

  // A finished run's log + result, kept after the progress modal closes so the
  // admin can still review what the training / ranking actually did.
  const [lastRun, setLastRun] = useState<{
    mode: "scan" | "rank" | "train";
    finishedAt: string;
    logs: LogLine[];
    trainInfo: TrainInfo | null;
    rankedCount: number;
    error: string;
  } | null>(null);
  const logLinesRef = useRef<LogLine[]>([]);
  // Set by a run that actually produced results, so the persist effect below
  // never overwrites a good saved session with an empty/aborted run.
  const persistRef = useRef(false);
  // File paths queued by the CURRENT run - the progress window lists only these
  // (the docs state itself is a pool of every run's documents).
  const runPathsRef = useRef<Set<string>>(new Set());
  const [showTrainLog, setShowTrainLog] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showStandaloneLog, setShowStandaloneLog] = useState(false);

  // ---- which program's ranking is on screen (the clickable chips) --------
  // `ranked`/`docs` are POOLS of every ranked program; these derive the view
  // of the one selected by the results chips (displayProgramId).
  const programCounts = new Map<number, number>();
  ranked.forEach((r) => {
    const id = resolveProgramId(r, programs);
    if (id != null) programCounts.set(id, (programCounts.get(id) ?? 0) + 1);
  });
  const resultPrograms: { id: number; name: string; count: number }[] = [
    ...programs
      .filter((p) => programCounts.has(p.scholarship_id))
      .map((p) => ({
        id: p.scholarship_id,
        name: p.scholarship_name,
        count: programCounts.get(p.scholarship_id) as number,
      })),
    ...Array.from(programCounts.keys())
      .filter((id) => !programs.some((p) => p.scholarship_id === id))
      .map((id) => ({ id, name: `Program #${id}`, count: programCounts.get(id) as number })),
  ];
  const savedProgramCounts = new Map<number, number>();
  const savedRowsByProgram = new Map<number, RankedRow[]>();
  restoreSavedRankings(savedRankings, chedForms).forEach((row) => {
    const id = resolveProgramId(row, programs);
    if (id == null) return;
    savedProgramCounts.set(id, (savedProgramCounts.get(id) ?? 0) + 1);
    savedRowsByProgram.set(id, [...(savedRowsByProgram.get(id) ?? []), row]);
  });
  const savedProgramOptions = [...savedProgramCounts.entries()].map(([id, count]) => ({
    id,
    count,
    name: programs.find((program) => program.scholarship_id === id)?.scholarship_name
      ?? savedRowsByProgram.get(id)?.[0]?.scholarship
      ?? `Program #${id}`,
  }));
  const effectiveDeleteProgramId =
    deleteProgramId != null && savedProgramCounts.has(deleteProgramId)
      ? deleteProgramId
      : (savedProgramOptions[0]?.id ?? null);
  const selectedDeleteProgram = savedProgramOptions.find(
    (program) => program.id === effectiveDeleteProgramId,
  ) ?? null;
  const effectiveDisplayId =
    displayProgramId != null && programCounts.has(displayProgramId)
      ? displayProgramId
      : (resultPrograms[0]?.id ?? null);
  const displayProgramName = resultPrograms.find((program) => program.id === effectiveDisplayId)?.name;
  const displayOcrAnalytics =
    ocrAnalytics && (ocrAnalyticsProgramId === effectiveDisplayId || (ocrAnalyticsProgramId == null && effectiveDisplayId != null))
      ? ocrAnalytics
      : null;
  const displayAnalyticsTrainInfo =
    trainInfo && (ocrAnalyticsProgramId === effectiveDisplayId || (ocrAnalyticsProgramId == null && effectiveDisplayId != null) || trainInfo.external)
      ? trainInfo
      : null;
  const displayAnalyticsMode =
    ocrAnalyticsProgramId === effectiveDisplayId ? lastRun?.mode : undefined;
  // Only the displayed program's rows - unless a single program (or rows whose
  // program cannot be resolved) makes the choice pointless.
  const viewRanked =
    resultPrograms.length > 1 && effectiveDisplayId != null
      ? ranked.filter((r) => resolveProgramId(r, programs) === effectiveDisplayId)
      : ranked;
  // The progress window lists only the CURRENT run's queued documents.
  const runDocs = docs.filter((d) => runPathsRef.current.has(d.path));

  const logRef = useRef<HTMLDivElement | null>(null);

  async function refreshHistFile() {
    try {
      const res = await fetch("/api/ml/training-data");
      if (!res.ok) return;
      const json = await res.json();
      setHistFile(json.file || null);
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await fetch("/api/ml/training-data");
        if (!res.ok || ignore) return;
        const json = await res.json();
        if (!ignore) setHistFile(json.file || null);
      } catch {
        // non-fatal
      }
    })();
    return () => { ignore = true; };
  }, []);

  async function uploadHistFile(file: File) {
    setHistBusy(true);
    setHistError("");
    try {
      const prepare = await fetch("/api/ml/training-data?mode=prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size }),
      });
      const prepared = await prepare.json().catch(() => ({}));
      if (!prepare.ok) throw new Error(prepared.error || `Upload preparation failed (${prepare.status})`);

      const { error: uploadError } = await getSupabase()
        .storage
        .from("training-data")
        .uploadToSignedUrl(prepared.path, prepared.token, file, {
          contentType: file.type || (file.name.toLowerCase().endsWith(".csv")
            ? "text/csv"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        });
      if (uploadError) throw new Error(`Training-data upload failed in Supabase Storage: ${uploadError.message}`);

      const res = new Response(JSON.stringify({ ok: true, name: file.name, size: file.size }), { status: 200 });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Upload failed (${res.status})`);
      await refreshHistFile();
      setMessage(
        `Machine learning train data "${json.name}" saved. Click Execute Training Data to train and deploy this file-only model.`
        + (json.warning ? ` ${json.warning}` : "")
      );
      toast.success("Machine learning train data uploaded.");
    } catch (err: unknown) {
      setHistError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setHistBusy(false);
      if (histInputRef.current) histInputRef.current.value = "";
    }
  }

  async function removeHistFile() {
    setHistBusy(true);
    setHistError("");
    try {
      const res = await fetch("/api/ml/training-data", { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `Remove failed (${res.status})`);
      }
      setHistFile(null);
      setMessage("Machine learning train data removed — the next ranking run uses the bundled sample only.");
    } catch (err: unknown) {
      setHistError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setHistBusy(false);
    }
  }

  useEffect(() => {
    let ignore = false;
    async function startFetching() {
      let sb: ReturnType<typeof getSupabase>;
      try {
        sb = getSupabase();
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Supabase configuration is missing.");
          setLoading(false);
        }
        return;
      }
      const { data: { session }, error: sessionError } = await sb.auth.getSession();
      if (sessionError) {
        if (!ignore) { setError(`Failed to load admin session: ${sessionError.message}`); setLoading(false); }
        return;
      }
      if (!session) { router.push("/login"); return; }

      const [chedQ, pendingQ, progQ, savedQ, rankQ] = await Promise.all([
        sb.from("ched_form_input")
          .select(`*, scholarship_applications!inner(
               application_id, application_status, application_date, scholarship_id,
               application_data,
               scholarship_programs(scholarship_name),
               student_accounts(last_name, given_name, middle_name, ext_name, student_number, program_name, year_level, sex, birthdate, registration_status)
             )`)
          .order("ched_form_id", { ascending: false }),
        sb.from("scholarship_applications")
          .select("application_id, student_id, scholarship_id")
          .eq("application_status", "Pending"),
        sb.from("scholarship_programs")
          .select("scholarship_id, scholarship_name, status")
          .order("created_at", { ascending: false }),
        sb.from("ranking_result")
          .select("ranking_id", { count: "exact", head: true }),
        sb.from("ranking_result")
          .select("application_id, ranking_position, priority_score, prediction_result, generated_date, declared_income, ocr_income, ocr_match_pct, income_used, income_need_pct, ocr_match_score, rank_score, itr_status, itr_name, itr_name_status, details")
          .order("ranking_position", { ascending: true }),
      ]);

      const loadedForms = (chedQ.data || []) as ChedForm[];
      const loadedRankings = (rankQ.data || []) as SavedRanking[];
      if (!chedQ.error) setChedForms(loadedForms);
      if (!rankQ.error) {
        setSavedRankings(loadedRankings);
        const restoredBase = restoreSavedRankings(loadedRankings, loadedForms);
        // Attach Barangay Indigency proof path (uploaded by student) so ranking
        // results can display it alongside ITR 1/2.
        const formByApp = new Map<number, ChedForm>();
        loadedForms.forEach((f) => formByApp.set(f.application_id, f));
        let restored = restoredBase.map((r) => {
          if (r.application_id == null) return r;
          const barangay = formByApp.get(r.application_id)?.barangay_indigency_path || null;
          return barangay
            ? { ...r, barangay_path: barangay, barangay_bucket: "barangay-documents" as const }
            : r;
        });
        try {
          const appIds = Array.from(new Set(restoredBase.map((r) => r.application_id).filter((v): v is number => typeof v === "number")));
          if (appIds.length) {
            const { data: brgyDocs } = await sb
              .from("support_documents")
              .select("application_id, file_path, document_type")
              .in("application_id", appIds)
              .eq("document_type", "Certificate of Indigency");
            const brgyMap = new Map<number, string>();
            (brgyDocs || []).forEach((d: { application_id?: number | null; file_path?: string | null }) => {
              const aid = Number(d?.application_id);
              if (Number.isFinite(aid) && d?.file_path) brgyMap.set(aid, String(d.file_path));
            });
            if (brgyMap.size) {
              restored = restored.map((r) =>
                r.application_id != null && !r.barangay_path && brgyMap.has(r.application_id)
                  ? {
                      ...r,
                      barangay_path: brgyMap.get(r.application_id) ?? null,
                      barangay_bucket: "support-documents" as const,
                    }
                  : r,
              );
            }
          }
        } catch {
          // Keep the CHED-backed values; legacy support documents are optional.
        }
        // Prefer the mirrored session (OCR readings, analytics, logs) over the
        // bare Supabase rows, but only when it is at least as new as the newest
        // saved ranking — otherwise another admin's later save wins.
        const newestSaved = loadedRankings.reduce<string>(
          (max, r) => (r.generated_date && r.generated_date > max ? r.generated_date : max),
          "",
        );
        const session = !ignore ? loadSession() : null;
        if (session && (!newestSaved || session.savedAt >= newestSaved)) {
          // The mirrored session holds the POOL of every ranked program.
          // Overlay it on the database rows (the richer detail wins per
          // application) instead of replacing them - otherwise a later run of
          // program B would hide program A's saved results on every reload.
          const sessionById = new Map<number, RankedRow>();
          session.ranked.forEach((r) => {
            if (r.application_id != null) sessionById.set(r.application_id, r);
          });
          const dbIds = new Set(
            restored.map((r) => r.application_id).filter((id): id is number => id != null),
          );
          setRanked([
            ...restored.map((r) =>
              r.application_id != null && sessionById.has(r.application_id)
                ? (sessionById.get(r.application_id) as RankedRow)
                : r,
            ),
            ...session.ranked.filter((r) => r.application_id == null || !dbIds.has(r.application_id)),
          ]);
          setOcrAnalytics(session.ocrAnalytics);
          setOcrAnalyticsProgramId(session.programId);
          setTrainInfo(session.trainInfo);
          setDocs(session.docs);
          setLogLines(session.logLines);
          logLinesRef.current = session.logLines;
          setLastRun({
            mode: "rank",
            finishedAt: new Date(session.savedAt).toLocaleTimeString("en-PH"),
            logs: session.logLines,
            trainInfo: session.trainInfo,
            rankedCount: session.ranked.length,
            error: "",
          });
        } else {
          setRanked(restored);
          // No fresh browser session (e.g. ranking was run by script) — load saved
          // analytics from DB first; fall back to synthesized summary from rows.
          let loadedSavedAnalytics = false;
          try {
            const ar = await fetch("/api/ml/run-analytics");
            if (ar.ok) {
              const ap = await ar.json();
              const savedA = ap?.analytics;
              if (savedA?.scan_analytics) {
                setOcrAnalytics(savedA.scan_analytics as ScanAnalytics);
                setOcrAnalyticsProgramId(savedA.program_id ?? null);
                loadedSavedAnalytics = true;
              }
              if (savedA?.train_info) setTrainInfo((prev) => prev ?? (savedA.train_info as TrainInfo));
            }
          } catch { /* non-blocking */ }
          if (!loadedSavedAnalytics && restored.length) {
            const total = restored.length;
            const withIncome = restored.filter((r) => r.ocr_income != null && Number.isFinite(Number(r.ocr_income)));
            const comparable = restored.filter((r) => r.ocr_income != null && r.declared_income != null);
            const exact = comparable.filter((r) => Math.abs(Number(r.ocr_income) - Number(r.declared_income)) < 0.005);
            const avgAlignVals = restored.map((r) => r.ocr_match_pct).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
            const withItr = restored.filter((r) => r.itr_path || r.itr_path_p2).length;
            setOcrAnalytics({
              documents_in_bucket: total,
              documents_scanned: withItr,
              skipped_documents: 0,
              linked_to_application: total,
              unlinked: 0,
              income_detected: withIncome.length,
              detection_rate_pct: total ? (withIncome.length / total) * 100 : 0,
              income_not_detected: total - withIncome.length,
              declared_income_available: comparable.length,
              scan_failures: 0,
              comparable: comparable.length,
              exact_matches: exact.length,
              mismatches: comparable.length - exact.length,
              match_rate_pct: comparable.length ? (exact.length / comparable.length) * 100 : null,
              avg_align_pct: avgAlignVals.length ? avgAlignVals.reduce((a, b) => a + b, 0) / avgAlignVals.length : null,
              income_confidence_mean: null,
              typed_accuracy_pct: comparable.length ? (exact.length / comparable.length) * 100 : null,
              avg_need_score: null,
              avg_confidence: null,
              total_ocr_ms: 0,
              engine_load_ms: 0,
              engine: { name: "RapidOCR (saved ranking run)" },
              scan_seconds: 0,
              cache_hits: 0,
              applicants_total: total,
              applicants_with_itr: withItr,
              applicants_without_itr: total - withItr,
            });
            setOcrAnalyticsProgramId(null);
          }
        }
      }
      setPendingCount(pendingQ.data?.length ?? 0);
      if (!savedQ.error) setSavedCount(savedQ.count ?? 0);
      if (!progQ.error) setPrograms((progQ.data || []) as { scholarship_id: number; scholarship_name: string; status?: string }[]);
      const byProgram: Record<number, number> = {};
      (pendingQ.data || []).forEach((row: { scholarship_id: number | null }) => {
        if (row.scholarship_id == null) return;
        byProgram[row.scholarship_id] = (byProgram[row.scholarship_id] || 0) + 1;
      });
      setPendingByProgram(byProgram);
      const queryErrors = [
        chedQ.error && `CHED forms: ${chedQ.error.message}`,
        pendingQ.error && `pending applications: ${pendingQ.error.message}`,
        progQ.error && `scholarship programs: ${progQ.error.message}`,
        savedQ.error && `saved ranking: ${savedQ.error.message}`,
        rankQ.error && `ranking results: ${rankQ.error.message}`,
      ].filter(Boolean);
      if (queryErrors.length) setError(`Some ranking data could not be loaded: ${queryErrors.join("; ")}`);
      if (!ignore) setLoading(false);
    }
    startFetching();
    return () => { ignore = true; };
  }, [router]);

  useEffect(() => {
    if (!busy) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [busy]);

  // Re-attach the finished run's detail once the modal closes. Supabase keeps
  // the ranking rows; localStorage keeps the OCR readings, analytics and logs
  // that the ranking table has nowhere to store.
  useEffect(() => {
    if (!persistRef.current || busy !== null) return;
    persistRef.current = false;
    const payload = {
      savedAt: new Date().toISOString(),
      programId: selectedProgramId,
      ranked,
      ocrAnalytics,
      trainInfo,
      docs,
      logLines,
    };
    saveSession(payload);
    // Persist important analytics to DB so they survive browser/session loss.
    if (ocrAnalytics || trainInfo) {
      fetch("/api/ml/run-analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program_id: selectedProgramId ?? null,
          mode: lastRun?.mode ?? "rank",
          scan_analytics: ocrAnalytics ?? null,
          train_info: trainInfo ?? null,
        }),
      }).catch(() => { /* non-blocking */ });
    }
  }, [busy, ranked, ocrAnalytics, trainInfo, docs, logLines, selectedProgramId, lastRun?.mode]);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [logLines]);

  // Load the deployed Random Forest model info so the "trained model used" badge
  // and model-analytics panel show even for rankings that were run outside the
  // browser (e.g. script run). This proves the Random Forest model is used.
  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await fetch("/api/ml/model-info");
        if (!res.ok) return;
        const m = await res.json();
        if (ignore || !m?.available) return;
        const mapped: TrainInfo = {
          n_samples: Number(m.n_samples ?? 0),
          n_real: Number(m.n_real ?? 0),
          n_synthetic: Number(m.n_synthetic ?? 0),
          n_csv: Number(m.n_csv ?? 0),
          dataset: (m.dataset as TrainDataset | null) ?? null,
          external: true,
          model_source: String(m.model_source ?? "external"),
          model_id: (m.model_id as string | null) ?? null,
          trained_at: (m.trained_at as string | null) ?? null,
          model_params: (m.model_params as TrainInfo["model_params"]) ?? undefined,
          persisted: Boolean(m.persisted),
          evaluation: (m.evaluation as TrainInfo["evaluation"]) ?? undefined,
          n_trees: Number(m.n_trees ?? 200),
          seed: Number(m.seed ?? 42),
          feature_columns: Array.isArray(m.feature_columns) ? (m.feature_columns as unknown[]).map(String) : [],
          accuracy: m.accuracy == null ? null : Number(m.accuracy),
          precision: m.precision == null ? null : Number(m.precision),
          recall: m.recall == null ? null : Number(m.recall),
          f1: m.f1 == null ? null : Number(m.f1),
          roc_auc: m.roc_auc == null ? null : Number(m.roc_auc),
          confusion_matrix: Array.isArray(m.confusion_matrix) ? (m.confusion_matrix as number[][]) : null,
          r2: m.r2 == null ? null : Number(m.r2),
          rmse: m.rmse == null ? null : Number(m.rmse),
          feature_importance: (m.feature_importance as Record<string, number>) ?? {},
          model_path: String(m.model_path ?? m.model_file ?? "backend/ml/models/scholarship_rf_model.joblib"),
          model_size_kb: Number(m.model_size_kb ?? 0),
          train_ms: Number(m.train_ms ?? 0),
          import_accounting: (m.import_accounting as TrainInfo["import_accounting"]) ?? null,
          csv_warnings: Array.isArray(m.csv_warnings) ? (m.csv_warnings as unknown[]).map(String) : [],
        };
        setTrainInfo((prev) => prev ?? mapped);
      } catch { /* ignore */ }
    })();
    return () => { ignore = true; };
  }, []);

  // Load saved analytics per selected/displayed program (so each program has its own analytics).
  useEffect(() => {
    if (!effectiveDisplayId || busy) return;
    let ignore = false;
    (async () => {
      try {
        const ar = await fetch(`/api/ml/run-analytics?program_id=${effectiveDisplayId}`);
        if (!ar.ok) return;
        const ap = await ar.json();
        const savedA = ap?.analytics;
        if (ignore) return;
        if (savedA?.scan_analytics) {
          setOcrAnalytics(savedA.scan_analytics as ScanAnalytics);
          setOcrAnalyticsProgramId(savedA.program_id ?? effectiveDisplayId);
        } else {
          // No saved per-program analytics row: synthesize from this program's rows.
          const rowsForProgram = ranked.filter((r) => resolveProgramId(r, programs) === effectiveDisplayId);
          if (rowsForProgram.length) {
            const total = rowsForProgram.length;
            const withIncome = rowsForProgram.filter((r) => r.ocr_income != null && Number.isFinite(Number(r.ocr_income)));
            const comparable = rowsForProgram.filter((r) => r.ocr_income != null && r.declared_income != null);
            const exact = comparable.filter((r) => Math.abs(Number(r.ocr_income) - Number(r.declared_income)) < 0.005);
            const avgAlignVals = rowsForProgram.map((r) => r.ocr_match_pct).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
            const withItr = rowsForProgram.filter((r) => r.itr_path || r.itr_path_p2).length;
            setOcrAnalytics({
              documents_in_bucket: total, documents_scanned: withItr, skipped_documents: 0,
              linked_to_application: total, unlinked: 0, income_detected: withIncome.length,
              detection_rate_pct: total ? (withIncome.length / total) * 100 : 0,
              income_not_detected: total - withIncome.length, declared_income_available: comparable.length,
              scan_failures: 0, comparable: comparable.length, exact_matches: exact.length,
              mismatches: comparable.length - exact.length,
              match_rate_pct: comparable.length ? (exact.length / comparable.length) * 100 : null,
              avg_align_pct: avgAlignVals.length ? avgAlignVals.reduce((a, b) => a + b, 0) / avgAlignVals.length : null,
              income_confidence_mean: null, typed_accuracy_pct: comparable.length ? (exact.length / comparable.length) * 100 : null,
              avg_need_score: null, avg_confidence: null, total_ocr_ms: 0, engine_load_ms: 0,
              engine: { name: "RapidOCR (saved ranking run)" }, scan_seconds: 0, cache_hits: 0,
              applicants_total: total, applicants_with_itr: withItr, applicants_without_itr: total - withItr,
            });
            setOcrAnalyticsProgramId(effectiveDisplayId);
          }
        }
        if (savedA?.train_info) setTrainInfo((prev) => prev ?? (savedA.train_info as TrainInfo));
      } catch { /* ignore */ }
    })();
    return () => { ignore = true; };
  }, [effectiveDisplayId, busy, ranked, programs]);

  // How many rows does the uploaded training file have? Counts only -
  // backend/ml/rows_report.py never returns a row's values.
  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!histFile) {
        setRowsInfo(null);
        setRowsError("");
        return;
      }
      const key = `${histFile.name}:${histFile.size}:${histFile.updated_at ?? ""}`;
      const cached = loadRowsCache();
      if (cached && cached.key === key) {
        setRowsInfo(cached.report);
        setRowsError("");
        return;
      }
      setRowsBusy(true);
      setRowsError("");
      try {
        const res = await fetch("/api/ml/training-rows", { cache: "no-store" });
        const json = (await res.json().catch(() => null)) as RowsReport | null;
        if (ignore) return;
        if (!res.ok || !json || json.available === false) {
          setRowsInfo(null);
          setRowsError(json?.error || `Row count unavailable (HTTP ${res.status}).`);
        } else {
          setRowsInfo(json);
          // Only cache when the report is for THIS file, so a replace-file
          // race can never pin an older count to a newer upload.
          if (!json.updated_at || !histFile.updated_at || json.updated_at === histFile.updated_at) {
            saveRowsCache(key, json);
          }
        }
      } catch (err) {
        if (!ignore) setRowsError(err instanceof Error ? err.message : "Row count unavailable.");
      } finally {
        if (!ignore) setRowsBusy(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [histFile]);

  async function viewItr(itrPath: string, bucket: "itr-documents" | "barangay-documents" | "support-documents" = "itr-documents") {
    const sb = getSupabase();
    // 1) Normal signing - works for buckets that have a storage read policy
    //    for the logged-in user.
    const { data, error: err } = await sb.storage.from(bucket).createSignedUrl(itrPath, 3600);
    if (data?.signedUrl) {
      window.open(data.signedUrl, "_blank");
      return;
    }
    // 2) Some buckets (e.g. itr-documents) have no SELECT policy, so the user's
    //    key gets 404 "Object not found" even though the file is there. Fall back
    //    to the server route, which signs with the service key.
    try {
      const res = await fetch("/api/storage/signed-url", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ bucket, paths: [itrPath] }),
      });
      const payload = (await res.json()) as { urls?: Record<string, string>; error?: string };
      const url = payload.urls?.[itrPath];
      if (res.ok && url) {
        window.open(url, "_blank");
        return;
      }
      setError(payload.error || err?.message || "Could not open the proof file.");
    } catch {
      setError(err?.message || "Could not open the proof file.");
    }
  }

  async function buildApplicants(): Promise<Applicant[]> {
    const sb = getSupabase();
    if (!selectedProgramId) throw new Error("Select a scholarship program before scanning or ranking.");
    const { data: pendingApps, error: appErr } = await sb
      .from("scholarship_applications")
      .select("application_id, student_id, application_data, scholarship_id, scholarship_programs(scholarship_name), student_accounts(given_name, last_name, student_number, program_name, year_level, sex, birthdate)")
      .eq("application_status", "Pending")
      .eq("scholarship_id", selectedProgramId);

    if (appErr) throw new Error(appErr.message);
    if (!pendingApps?.length) return [];

    const formMap: Record<number, ChedForm> = {};
    chedForms.forEach((c) => { formMap[c.application_id] = c; });

    const { data: acadRows } = await sb
      .from("support_academic_records")
      .select("student_id, shs_gwa, college_gpa");
    const acadByStudent = new Map<number, { shs_gwa?: number | null; college_gpa?: number | null }>();
    (acadRows || []).forEach((r) => {
      if (r.student_id != null) acadByStudent.set(Number(r.student_id), r);
    });

    // Barangay Indigency proof (for students who submitted barangay instead of ITR)
    const appIds = pendingApps.map((a) => a.application_id).filter((v): v is number => typeof v === "number");
    const barangayByApp = new Map<number, string>();
    if (appIds.length) {
      const { data: brgyDocs } = await sb
        .from("support_documents")
        .select("application_id, file_path, document_type")
        .in("application_id", appIds)
        .eq("document_type", "Certificate of Indigency");
      (brgyDocs || []).forEach((d: { application_id?: number | null; file_path?: string | null }) => {
        if (d?.application_id != null && d?.file_path) barangayByApp.set(Number(d.application_id), String(d.file_path));
      });
    }

    return pendingApps.map((app) => {
      const sa = Array.isArray(app.student_accounts) ? app.student_accounts[0] : app.student_accounts;
      const sp = Array.isArray(app.scholarship_programs) ? app.scholarship_programs[0] : app.scholarship_programs;
      const form = formMap[app.application_id];
      const applicationData = (app.application_data || {}) as {
        annual_income_family?: number;
        family_size?: number | null;
        itr_file?: string;
        itr_file_p2?: string;
        proof_type?: string;
      };
      const income = form?.annual_income_family ?? applicationData.annual_income_family ?? null;
      const familySize =
        typeof applicationData.family_size === "number" &&
        Number.isFinite(applicationData.family_size) &&
        applicationData.family_size >= 1
          ? applicationData.family_size
          : null;
      const proofType = applicationData.proof_type ?? null;
      const isItrProof = !proofType || /itr|income\s*tax\s*return|1701/i.test(proofType);
      const barangayNew = form?.barangay_indigency_path ?? null;
      const barangayLegacy = barangayByApp.get(Number(app.application_id)) ?? null;
      const barangayPath = barangayNew || barangayLegacy;
      const itrPath = isItrProof
        ? (form?.income_tax_return ?? applicationData.itr_file ?? null)
        : (barangayPath ?? null);
      const itrPathP2 = isItrProof
        ? (form?.income_tax_return_p2 ?? applicationData.itr_file_p2 ?? null)
        : null;
      const acad = acadByStudent.get(Number(app.student_id));
      const birthdate = form?.birthdate ?? sa?.birthdate ?? null;
      let age: number | null = null;
      if (birthdate) {
        const born = new Date(String(birthdate).slice(0, 10));
        if (!Number.isNaN(born.getTime())) {
          const now = new Date();
          age = now.getFullYear() - born.getFullYear()
            - ((now.getMonth(), now.getDate()) < (born.getMonth(), born.getDate()) ? 1 : 0);
        }
      }
      return {
        application_id: app.application_id,
        student_name: sa ? `${sa.last_name ?? ""}, ${sa.given_name ?? ""}` : `App #${app.application_id}`,
        student_number: sa?.student_number ?? "",
        scholarship: sp?.scholarship_name ?? "",
        program: sa?.program_name ?? null,
        annual_income_family: income ?? null,
        family_size: familySize,
        itr_path: itrPath ?? null,
        itr_path_p2: itrPathP2,
        barangay_path: barangayPath ?? null,
        barangay_bucket: barangayPath
          ? (barangayNew ? "barangay-documents" as const : "support-documents" as const)
          : null,
        proof_type: proofType,
        year_level: form?.year_level ?? sa?.year_level ?? null,
        sex: form?.sex ?? sa?.sex ?? null,
        shs_gwa: form?.shs_gwa ?? acad?.shs_gwa ?? null,
        college_gpa: form?.college_gpa ?? acad?.college_gpa ?? null,
        hasItr: !!(itrPath || itrPathP2),
        // statutory priority fields (CHED form has no solo-parent / 4Ps /
        // first-gen column yet - they arrive as null and score 0)
        disability: form?.disability ?? null,
        indigenous_people_group: form?.indigenous_people_group ?? null,
        solo_parent: null,
        first_gen: null,
        is_4ps: null,
        birthdate,
        age,
      } as Applicant;
    });
  }

  function pushLog(line: LogLine) {
    setLogLines((prev) => {
      const next = prev.length > 2500 ? prev.slice(-2000) : prev.slice();
      next.push(line);
      logLinesRef.current = next;
      return next;
    });
  }

  async function runPipeline(mode: "scan" | "rank" | "train") {
    const startedAt = Date.now();
    let localError = "";
    const runMode = mode === "rank" && !selectedProgramId && histFile ? "train" : mode;
    const isTrain = runMode === "train";
    const trainUploadedAndRank = runMode === "rank" && Boolean(histFile);
    if (!isTrain && !selectedProgramId) {
      setError("Select a scholarship program first — only that program's student applications are scanned and ranked.");
      return;
    }
    if (isTrain && !histFile) {
      setError("Upload a CSV / Excel training file first — the train-only ranking trains on that file and ranks its own rows.");
      return;
    }
    const programName = programs.find((p) => p.scholarship_id === selectedProgramId)?.scholarship_name || `program #${selectedProgramId}`;
    setMessage("");
    setError("");
    setBusy(runMode);
    setProgressVisible(true);
    setShowStandaloneLog(false);
    setShowTrainLog(false);
    setLastRun(null);
    setPhase("scanning");
    setElapsed(0);
    setProgress({ done: 0, total: 0 });
    // The docs/ranked pools keep every program's results; only the CURRENT
    // run's queued files are tracked for the progress window.
    runPathsRef.current = new Set();
    setLogLines([]);
    logLinesRef.current = [];
    setOcrAnalyticsProgramId(isTrain ? null : selectedProgramId);
    if (isTrain) {
      setOcrAnalytics(null);
      setTrainInfo(null);
      pushLog({ msg: `Starting file-only training from "${histFile?.name}" (backend/ml/pipeline.py)...` });
      pushLog({ msg: "No program selection needed for training: the uploaded file is the only training dataset." });
      pushLog({ msg: "Colab-notebook setup: 200 trees, max_depth 3, min_samples_leaf 200, seed 42." });
    } else {
      pushLog({ msg: `Starting ${runMode === "scan" ? "OCR scan" : trainUploadedAndRank ? "OCR + uploaded-data training + Random Forest ranking" : "OCR + Random Forest ranking"} (python ml/pipeline.py)...` });
      pushLog({ msg: `Selected scholarship program: ${programName} (${selectedProgramId ? pendingByProgram[selectedProgramId] || 0 : 0} pending application(s)).` });
      pushLog({ msg: "Loading pending applicants from Supabase..." });
      if (runMode === "rank") {
        setOcrAnalytics(null);
        setTrainInfo(null);
      }
    }
    if (runMode === "scan") {
      setOcrAnalytics(null);
      setTrainInfo(null);
    }

    // Declared before the try so the finally block can read them - a finished
    // run's log + metrics stay on screen after the progress modal closes.
    let finalAnalytics: ScanAnalytics | null = null;
    let finalRows: RankedRow[] = [];
    let finalTrainInfo: TrainInfo | null = null;
    const applicantsById = new Map<number, Applicant>();

    try {
      const applicants = isTrain ? [] : await buildApplicants();
      applicants.forEach((applicant) => applicantsById.set(applicant.application_id, applicant));
      if (!isTrain && !applicants.length) {
        localError = `No pending application is waiting under "${programName}". Choose another program or wait for students to apply.`;
        setError(localError);
        pushLog({ msg: localError, stderr: true });
        setBusy(null);
        return;
      }
      const eligible = applicants.filter((a) => a.itr_path || a.itr_path_p2);
      if (runMode === "rank" && !eligible.length) {
        // Training must never be blocked by missing ITR / income: the Random
        // Forest still fits on the synthetic + historical rows, and every
        // applicant without income trains with the neutral need score (50).
        pushLog({
          msg:
            "No pending applicant has an uploaded proof file - continuing anyway. "
          + "The typed declared income is the ranking income when no income figure can be read. "
          + "Applicants without declared income are scored with the model's missing-value handling.",
        });
      }

      const queued = isTrain ? [] : applicants.filter((a) => a.itr_path || a.itr_path_p2);
      setProgress({ done: 0, total: queued.length });
      if (queued.length) {
        const queuedDocs: DocUi[] = queued.map((a, i) => ({
          path: (a.itr_path || a.itr_path_p2) as string,
          application_id: a.application_id,
          student_name: a.student_name,
          declared_income: a.annual_income_family ?? null,
          path2: a.itr_path && a.itr_path_p2 ? a.itr_path_p2 : undefined,
          page_no: a.itr_path ? 1 : 2,
          index: i + 1,
          total: queued.length,
          status: "queued" as const,
        }));
        queuedDocs.forEach((d) => runPathsRef.current.add(d.path));
        setDocs((prev) => mergeDocs(prev, queuedDocs));
        pushLog({ msg: `Queued ${queued.length} proof document(s) for OCR scanning (ITR / Barangay Indigency):` });
        queued.forEach((a, i) =>
          pushLog({
            msg: `  [${i + 1}/${queued.length}] ${a.itr_path || a.itr_path_p2}${a.itr_path && a.itr_path_p2 ? ` + ${a.itr_path_p2}` : ""} - ${a.student_name} (declared ${peso(a.annual_income_family)})`,
          }),
        );
      } else if (!isTrain) {
        pushLog({ msg: "No proof file is linked to an applicant in this program; no documents will be scanned." });
      }
      if (queued.length) pushLog({ msg: "Handing this program's linked proof documents to the OCR engine..." });

      const res = await fetch(PIPELINE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isTrain
            ? {
                // Train-only: the uploaded file supplies every row. Hyperparameters
                // mirror the Colab notebook's proof-of-dataset run.
                mode: "train",
                seed: 42,
                n_trees: 200,
                n_synth: 0,
                max_depth: 3,
                min_samples_leaf: 200,
                applicants: [],
              }
            : {
          mode: runMode,
          train_uploaded: trainUploadedAndRank,
          seed: trainUploadedAndRank ? 42 : 2026,
          n_trees: trainUploadedAndRank ? 200 : 100,
          n_synth: trainUploadedAndRank ? 0 : 800,
          ...(trainUploadedAndRank ? { max_depth: 3, min_samples_leaf: 200 } : {}),
          applicants: applicants.map((a) => ({
            application_id: a.application_id,
            student_name: a.student_name,
            student_number: a.student_number,
            scholarship: a.scholarship,
            program: a.program,
            declared_income: a.annual_income_family,
            family_size: a.family_size,
            itr_path: a.itr_path,
            itr_path_p2: a.itr_path_p2,
            proof_type: a.proof_type,
            year_level: a.year_level,
            sex: a.sex,
            shs_gwa: a.shs_gwa,
            college_gpa: a.college_gpa,
            disability: a.disability,
            indigenous_people_group: a.indigenous_people_group,
            solo_parent: a.solo_parent,
            first_gen: a.first_gen,
            is_4ps: a.is_4ps,
            birthdate: a.birthdate,
            age: a.age,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || body?.message || `Pipeline request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawDone = false;
      let doneOk = false;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl = buffer.indexOf("\n");
        while (nl >= 0) {
          const raw = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          nl = buffer.indexOf("\n");
          if (!raw) continue;

          let event: Record<string, unknown>;
          try {
            event = JSON.parse(raw) as Record<string, unknown>;
          } catch {
            continue;
          }

          const type = String(event.type);
          if (type === "log") {
            pushLog({ t: event.t as number | undefined, msg: String(event.msg ?? ""), stderr: event.stream === "stderr" });
          } else if (type === "start") {
            const weights = (event.weights || {}) as Record<string, unknown>;
            const stack = (event.stack || {}) as Record<string, unknown>;
            const limits = (event.limits || {}) as Record<string, unknown>;
            pushLog({
              t: event.t as number | undefined,
              msg: `Pipeline started: mode=${String(event.mode)}, applicants=${Number(event.applicants) || 0}, seed=${Number(event.seed) || 0}, trees=${Number(event.n_trees) || 0}.`,
            });
            pushLog({
              t: event.t as number | undefined,
              msg: `Ranking weights: need=${String(weights.need ?? "n/a")}, OCR=${String(weights.ocr ?? "n/a")}, academics=${String(weights.academic ?? "n/a")}; the OCR-read ITR amount is the ranking income when it can be read (the declared figure is the audit).`,
            });
            pushLog({
              t: event.t as number | undefined,
              msg: `Income thresholds: floor=${String(limits.income_floor ?? "n/a")}, ceiling=${String(limits.income_ceil ?? "n/a")}, high-need=${String(limits.high_need_income ?? "n/a")}.`,
            });
            pushLog({
              t: event.t as number | undefined,
              msg: `Runtime: Python ${String(stack.python ?? "n/a")}, NumPy ${String(stack.numpy ?? "n/a")}, scikit-learn ${String(stack["scikit-learn"] ?? "n/a")}, RapidOCR ${String(stack["rapidocr-onnxruntime"] ?? "n/a")}, ONNX Runtime ${String(stack.onnxruntime ?? "n/a")}.`,
            });
          } else if (type === "doc") {
            const index = Number(event.index);
            const total = Number(event.total);
            setProgress({ done: (index || 1) - 1, total });
            setDocs((prev) => {
              const next = prev.slice();
              const existing = next.findIndex((d) => d.path === event.path);
              const base: DocUi = {
                path: String(event.path),
                application_id: null,
                student_name: (event.student_name as string) || null,
                declared_income: (event.declared_income as number) || null,
                index,
                total,
                status: "scanning",
              };
              if (existing >= 0) next[existing] = { ...next[existing], ...base };
              else next.push(base);
              return next;
            });
          } else if (type === "doc_result") {
            const record = event.record as DocRecord;
            setProgress({ done: Number(event.done ?? event.index ?? 0), total: Number(event.total ?? 0) });
            setDocs((prev) => {
              const next = prev.slice();
              const existing = next.findIndex((d) => d.path === record.path);
              const ui: DocUi = {
                ...record,
                index: existing >= 0 ? next[existing].index : prev.length + 1,
                total: Number(event.total ?? 0),
                status: (event.status as DocUi["status"]) || "done",
              };
              if (existing >= 0) next[existing] = ui;
              else next.push(ui);
              return next;
            });
            const m = record.match;
            const student = record.student_name || `application #${record.application_id ?? "?"}`;
            pushLog({
              t: event.t as number | undefined,
              msg:
                `${student} | ${record.path}${record.path2 ? ` + ${record.path2}` : ""} \u2192 ${record.ocr_value != null ? peso(record.ocr_value) : "no income detected"}` +
                (record.income_page ? ` (selected Page ${record.income_page})` : "") +
                (record.method ? `; method=${record.method}` : "") +
                (record.anchor ? `; anchor="${record.anchor}"` : "") +
                (record.amount_line ? `; amount line="${record.amount_line}"` : "") +
                (record.income_confidence != null ? `; income confidence=${record.income_confidence.toFixed(3)}` : "") +
                (record.attempts ? `; OCR passes=${record.attempts}` : "") +
                (record.ocr_name
                  ? `; Item 8 name="${record.ocr_name}" (${record.name_match?.status ?? "not_comparable"})`
                  : "") +
                (record.variant ? `; preprocessing=${record.variant} (${(record.steps || []).join(", ")})` : "") +
                (m && record.declared_income != null
                  ? m.status === "not_comparable"
                    ? `; declared/model income=${peso(record.declared_income)}, no OCR match percentage`
                    : `; declared/model income=${peso(record.declared_income)}, OCR alignment=${pct(m.align_pct, 2)} (${m.status})`
                  : "") +
                `; scan=${record.ocr_ms ?? 0} ms, ${record.line_count ?? 0} detected text lines` +
                (record.cached ? "; cached result reused" : "") +
                (record.error ? `; result=${record.error}` : "") +
                (record.skipped ? `; skipped=${record.skipped}` : ""),
            });
          } else if (type === "scan_progress") {
            setProgress({ done: Number(event.done), total: Number(event.total) });
          } else if (type === "scan_analytics") {
            const analytics = event.analytics as ScanAnalytics;
            setOcrAnalytics(analytics);
            finalAnalytics = analytics;
          } else if (type === "preprocess") {
            const rowLabel = event.row_label === "training" ? "training" : "applicant";
            const columns = Array.isArray(event.feature_columns) ? event.feature_columns.map(String) : [];
            const shape = Array.isArray(event.matrix_shape) ? event.matrix_shape.map(Number) : [];
            const medians = (event.medians || {}) as Record<string, unknown>;
            pushLog({
              t: event.t as number | undefined,
              msg: `Preprocessed ${Array.isArray(event.rows) ? event.rows.length : 0} ${rowLabel} row(s) into a ${shape[0] ?? 0}x${shape[1] ?? columns.length} feature matrix using NumPy and median imputation.`,
            });
            pushLog({
              t: event.t as number | undefined,
              msg: `Preprocessing feature order: ${columns.join(", ") || "none"}.`,
            });
            if (Object.keys(medians).length) {
              pushLog({
                t: event.t as number | undefined,
                msg: `Preprocessing medians: ${Object.entries(medians).map(([name, value]) => `${name}=${String(value)}`).join(", ")}.`,
              });
            }
            for (const rawRow of (Array.isArray(event.rows) ? event.rows : [])) {
              const row = rawRow as Record<string, unknown>;
              if (!row.student_name && row.application_id == null) continue;
              pushLog({
                t: event.t as number | undefined,
                msg: `Preprocessed ${String(row.student_name || `application #${row.application_id}`)}: model income=${row.income_used == null ? "missing" : peso(Number(row.income_used))} (${String(row.income_source || "unknown")}), need=${String(row.financial_need_score ?? "n/a")}/100, OCR audit=${row.ocr_match_pct == null ? "not comparable" : `${String(row.ocr_match_pct)}%`}, target=${String(row.priority_target ?? "n/a")}.`,
              });
            }
          } else if (type === "train") {
            setPhase("training");
            setTrainInfo(event as unknown as TrainInfo);
            finalTrainInfo = event as unknown as TrainInfo;
            const modelPath = typeof event.model_path === "string" ? event.model_path : "the deployed model";
            const isExternal = Boolean(event.external || event.model_source === "external");
            pushLog({
              t: event.t as number | undefined,
              msg: isExternal
                ? `Using deployed Random Forest: ${modelPath} (${Number(event.n_trees) || 0} trees, ${Array.isArray(event.feature_columns) ? event.feature_columns.length : 0} features). Holdout accuracy metrics are not included in this ranking run.`
                : event.evaluation && (event.evaluation as { available?: boolean }).available
                  ? `Random Forest trained: observed-label holdout accuracy ${event.accuracy != null ? fpct(Number(event.accuracy)) : "n/a"}, F1 ${event.f1 != null ? fpct(Number(event.f1)) : "n/a"}, ROC-AUC ${event.roc_auc != null ? fpct(Number(event.roc_auc), 2) : "n/a"}.`
                  : "Random Forest trained, but no observed NPCINC labels were available for independent evaluation; proxy-label metrics are not reported.",
            });
            pushLog({
              t: event.t as number | undefined,
              msg: `Model details: source=${String(event.model_source || (event.external ? "external" : "trained in this run"))}, ID=${String(event.model_id || "unavailable")}, trained=${String(event.trained_at || "this run or unavailable")}, samples=${Number(event.n_samples) || 0} (CSV=${Number(event.n_csv) || 0}, real=${Number(event.n_real) || 0}, synthetic=${Number(event.n_synthetic) || 0}), trees=${Number(event.n_trees) || 0}, seed=${Number(event.seed) || 0}, fit time=${Number(event.train_ms) || 0} ms.`,
            });
            const params = (event.model_params || {}) as Record<string, unknown>;
            if (Object.keys(params).length) {
              pushLog({
                t: event.t as number | undefined,
                msg: `Random Forest parameters: ${Object.entries(params).map(([name, value]) => `${name}=${String(value)}`).join(", ")}.`,
              });
            }
            const evaluation = (event.evaluation || {}) as Record<string, unknown>;
            if (evaluation.available) {
              const confusion = Array.isArray(event.confusion_matrix)
                ? (event.confusion_matrix as number[][]).map((row) => `[${row.join(", ")}]`).join(" ")
                : "unavailable";
              pushLog({
                t: event.t as number | undefined,
                msg: `Observed-label holdout: ${String(evaluation.n_train ?? "n/a")} train / ${String(evaluation.n_test ?? "n/a")} test rows; accuracy=${event.accuracy == null ? "n/a" : fpct(Number(event.accuracy))}, precision=${event.precision == null ? "n/a" : fpct(Number(event.precision))}, recall=${event.recall == null ? "n/a" : fpct(Number(event.recall))}, F1=${event.f1 == null ? "n/a" : fpct(Number(event.f1))}, ROC-AUC=${event.roc_auc == null ? "n/a" : fpct(Number(event.roc_auc))}; confusion matrix=${confusion}.`,
              });
            } else {
              pushLog({
                t: event.t as number | undefined,
                msg: "No independent holdout accuracy is available for this model run because observed labels were unavailable.",
              });
            }
            if (Array.isArray(event.feature_columns)) {
              pushLog({
                t: event.t as number | undefined,
                msg: `Model feature order: ${(event.feature_columns as string[]).join(", ")}.`,
              });
            }
            pushLog({
              t: event.t as number | undefined,
              msg: `Model artifact: ${String(event.model_path || "path unavailable")}; size=${Number(event.model_size_kb) || 0} KB; persistent storage=${event.persisted ? "confirmed" : "not confirmed"}.`,
            });
            const importance = (event.feature_importance || {}) as Record<string, unknown>;
            if (Object.keys(importance).length) {
              pushLog({
                t: event.t as number | undefined,
                msg: `Feature importance: ${Object.entries(importance).sort((a, b) => Number(b[1]) - Number(a[1])).map(([name, value]) => `${name}=${(Number(value) * 100).toFixed(2)}%`).join(", ")}.`,
              });
            }
          } else if (type === "rank") {
            setPhase("ranking");
            finalRows = ((event.rows as RankedRow[]) || []).map((row) => {
              const applicant = row.application_id == null ? undefined : applicantsById.get(row.application_id);
              return {
                ...row,
                // Tag every row with the program it was ranked under, so the
                // results panel can group all runs and show one per program.
                scholarship_id: row.scholarship_id ?? selectedProgramId,
                ...(applicant
                  ? {
                      itr_path: applicant.itr_path,
                      itr_path_p2: applicant.itr_path_p2,
                      barangay_path: applicant.barangay_path ?? null,
                      barangay_bucket: applicant.barangay_bucket ?? null,
                      proof_type: row.proof_type ?? applicant.proof_type ?? null,
                    }
                  : {}),
              };
            });
            setRanked((prev) => mergeRankedRows(prev, finalRows, programs));
          } else if (type === "error") {
            const message = String(event.message ?? "Pipeline error");
            localError = message;
            pushLog({ msg: `ERROR: ${message}`, stderr: true });
            if (event.trace) pushLog({ msg: String(event.trace), stderr: true });
          } else if (type === "done") {
            sawDone = true;
            doneOk = Boolean(event.ok);
            if (!finalAnalytics && event.scan_analytics) {
              finalAnalytics = event.scan_analytics as ScanAnalytics;
              setOcrAnalytics(finalAnalytics);
            }
            if (!finalRows.length && Array.isArray(event.rankings) && event.rankings.length) {
              finalRows = (event.rankings as RankedRow[]).map((row) => {
                const applicant = row.application_id == null ? undefined : applicantsById.get(row.application_id);
                return {
                  ...row,
                  scholarship_id: row.scholarship_id ?? selectedProgramId,
                  ...(applicant
                    ? {
                        itr_path: applicant.itr_path,
                        itr_path_p2: applicant.itr_path_p2,
                        barangay_path: applicant.barangay_path ?? null,
                        barangay_bucket: applicant.barangay_bucket ?? null,
                      }
                    : {}),
                };
              });
              setRanked((prev) => mergeRankedRows(prev, finalRows, programs));
            }
          }
        }
      }

      if (!sawDone) {
        throw new Error("The OCR/ML pipeline closed before it finished. Check the Python environment.");
      }

      if (runMode === "rank" && doneOk && !localError && finalRows.length) {
        setPhase("saving");
        const sb = getSupabase();
        const rows = finalRows
          .filter((row): row is RankedRow & { application_id: number } => row.application_id != null)
          .map((row, i) => ({
          application_id: row.application_id,
          priority_score: row.priority_score,
          ranking_position: i + 1,
          prediction_result: row.prediction,
          generated_date: new Date().toISOString(),
          // Full OCR / rank-score proof, stored with the row so the result is
          // still there after a refresh, in another browser, or for CHED.
          declared_income: row.declared_income ?? row.annual_income_family ?? null,
          ocr_income: row.ocr_income ?? null,
          ocr_match_pct: row.ocr_match_pct ?? null,
          income_used: row.income_used ?? null,
          income_need_pct: row.income_need_pct ?? null,
          ocr_match_score: row.ocr_match_score ?? null,
          rank_score: row.rank_score ?? null,
          itr_status:
            row.itr_trust ??
            (row.itr_path || row.itr_path_p2
              ? row.ocr_income != null
                ? "verified"
                : "unreadable"
              : "no_itr"),
          itr_name: row.itr_name ?? null,
          itr_name_status: row.itr_name_status ?? null,
          // Full proof in one jsonb: how the rank score was assembled plus
          // the ITR name verification, readable after any refresh/browser.
          details: {
            rank_score: row.rank_score ?? null,
            priority_score: row.priority_score ?? null,
            income_need_pct: row.income_need_pct ?? null,
            ocr_match_score: row.ocr_match_score ?? null,
            income_source: row.income_source ?? null,
            proof_type: row.proof_type ?? null,
            proof_category: row.proof_category ?? null,
            document_type: row.document_type ?? null,
            ocr_document_status: row.ocr_document_status ?? null,
            itr_name: row.itr_name ?? null,
            itr_name_status: row.itr_name_status ?? null,
            itr_name_matched_part: row.itr_name_matched_part ?? null,
            itr_status: row.itr_trust ?? null,
          } satisfies RankDetails,
          }));
        const { error: deleteErr } = await sb
          .from("ranking_result")
          .delete()
          .in("application_id", rows.map((row) => row.application_id));
        if (deleteErr) {
          localError = `Ranking computed but existing results could not be replaced: ${deleteErr.message}`;
        }
        if (!localError) {
          const { error: saveErr } = await sb.from("ranking_result").insert(rows);
          if (saveErr) localError = `Ranking computed but saving to ranking_result failed: ${saveErr.message}`;
        }
        if (!localError) {
          const [countQ, savedQ] = await Promise.all([
            sb.from("ranking_result").select("ranking_id", { count: "exact", head: true }),
            sb.from("ranking_result")
              .select("application_id, ranking_position, priority_score, prediction_result, generated_date, declared_income, ocr_income, ocr_match_pct, income_used, income_need_pct, ocr_match_score, rank_score, itr_status, itr_name, itr_name_status, details")
              .order("ranking_position", { ascending: true }),
          ]);
          if (countQ.error) localError = `Ranking saved, but its saved-result count could not be refreshed: ${countQ.error.message}`;
          if (savedQ.error) localError = `Ranking saved, but saved results could not be reloaded: ${savedQ.error.message}`;
          if (!countQ.error) setSavedCount(countQ.count ?? 0);
          if (!savedQ.error) setSavedRankings((savedQ.data || []) as SavedRanking[]);
        }
      }

      if (sawDone && !doneOk && !localError) {
        localError = "The pipeline reported that it did not finish successfully.";
      }

      const seconds = Math.round((Date.now() - startedAt) / 1000);
      if (localError) {
        setError(localError);
      } else {
        setMessage(
          runMode === "scan"
            ? `OCR scan finished in ${seconds}s \u2014 ${finalAnalytics?.income_detected ?? 0} of ${finalAnalytics?.documents_scanned ?? 0} ITR image(s) produced an income value.`
            : isTrain
              ? `Train-only run finished in ${seconds}s \u2014 the Random Forest fit on the uploaded file${
                  finalTrainInfo?.persisted ? " and the model plus analytics were saved to Storage" : ", but the model could not be saved to persistent Storage"
                }.`
              : trainUploadedAndRank
                ? `Training and ranking complete in ${seconds}s \u2014 the uploaded file trained the model, which then ranked ${finalRows.length} applicant(s) after OCR.`
                : `Ranking complete in ${seconds}s \u2014 ${finalRows.length} applicant(s) prioritized by the trained model; annual income breaks probability ties.`,
        );

      }
      setElapsed(0);
    } catch (err: unknown) {
      localError = err instanceof Error ? err.message : "Failed to run the OCR / ranking pipeline.";
      setError(localError);
      pushLog({ msg: `RUN FAILED: ${localError}`, stderr: true });
    } finally {
      // Keep a finished run's log + metrics on screen after the progress modal
      // closes, so the admin has proof of what the training / ranking did.
      const finished = {
        mode: runMode,
        finishedAt: new Date().toLocaleTimeString("en-PH"),
        logs: logLinesRef.current.slice(),
        trainInfo: finalTrainInfo,
        rankedCount: finalRows.length,
        error: localError,
      };
      setLastRun(finished);
      setShowStandaloneLog(runMode === "scan" || Boolean(localError));
      // The finished run's program takes over the results view (its chip
      // activates) so the admin immediately sees the rows that were just ranked.
      if (finalRows.length && !localError && selectedProgramId != null) {
        setDisplayProgramId(selectedProgramId);
      }
      setBusy(null);
      // Only a run that actually produced rows/analytics is worth persisting;
      // an aborted or empty run must not wipe the previous good session.
      if (finalRows.length || finalAnalytics || finalTrainInfo) persistRef.current = true;
    }
  }

  async function deleteSavedRanking() {
    if (savedBusy || !selectedDeleteProgram) return;
    const savedRows = savedRowsByProgram.get(selectedDeleteProgram.id) ?? [];
    const applicationIds = savedRows
      .map((row) => row.application_id)
      .filter((id): id is number => id != null);
    if (!applicationIds.length) return;
    const ok = window.confirm(
      `Delete the saved ranking for "${selectedDeleteProgram.name}" (${applicationIds.length} applicant(s))? Other programs' saved rankings will remain.`
    );
    if (!ok) return;
    setSavedBusy(true);
    try {
      const sb = getSupabase();
      const { data: deletedRows, error: delErr } = await sb
        .from("ranking_result")
        .delete()
        .in("application_id", applicationIds)
        .select("application_id");
      if (delErr) throw new Error(delErr.message);
      if (!deletedRows?.length) {
        throw new Error("No saved ranking rows were deleted. Check that you have permission to delete this program's ranking.");
      }

      const deletedApplicationIds = new Set(
        deletedRows.map((row) => row.application_id),
      );
      const nextSavedRankings = savedRankings.filter(
        (row) => !deletedApplicationIds.has(row.application_id),
      );
      const nextRanked = ranked.filter(
        (row) => resolveProgramId(row, programs) !== selectedDeleteProgram.id,
      );
      const nextDocs = docs.filter(
        (doc) => doc.application_id == null || !deletedApplicationIds.has(doc.application_id),
      );
      setSavedRankings(nextSavedRankings);
      setSavedCount(nextSavedRankings.length);
      setRanked(nextRanked);
      setDocs(nextDocs);

      const session = loadSession();
      if (session) {
        const sessionRanked = session.ranked.filter(
          (row) => resolveProgramId(row, programs) !== selectedDeleteProgram.id,
        );
        if (sessionRanked.length) {
          saveSession({
            ...session,
            ranked: sessionRanked,
            docs: session.docs.filter(
              (doc) => doc.application_id == null || !deletedApplicationIds.has(doc.application_id),
            ),
            ocrAnalytics: null,
            trainInfo: null,
            logLines: [],
          });
        } else {
          clearSession();
        }
      }

      const nextProgram = savedProgramOptions.find(
        (program) => program.id !== selectedDeleteProgram.id,
      );
      if (displayProgramId === selectedDeleteProgram.id) {
        setDisplayProgramId(nextProgram?.id ?? null);
      }
      setDeleteProgramId(nextProgram?.id ?? null);
      setLastRun(null);
      setOcrAnalytics(null);
      setTrainInfo(null);
      setLogLines([]);
      logLinesRef.current = [];
      setMessage(
        `Deleted ${deletedRows.length} saved ranking row(s) for "${selectedDeleteProgram.name}"; other programs' rankings were kept.`,
      );
      toast.success(`Deleted ${deletedRows.length} ranking row(s) for ${selectedDeleteProgram.name}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete the saved ranking.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSavedBusy(false);
    }
  }

  function exportChedFormsCsv() {
    // Only applications with an EXECUTED ranking (saved in ranking_result) are exported.
    if (!savedRankings.length) {
      setError("No ranking has been executed yet — nothing is saved in the ranking datastore, so there is nothing to export. Run 'Execute AI Ranking' first.");
      toast.error("No executed ranking yet — nothing to export.");
      return;
    }
    const rankedIds = new Set(savedRankings.map((r) => r.application_id));
    const rowsToExport = chedForms.filter((c) => rankedIds.has(c.application_id));
    if (!rowsToExport.length) {
      setError("The executed ranking does not reference any CHED form submission — nothing to export.");
      toast.error("No CHED forms match the executed ranking.");
      return;
    }

    // In-session preprocessing sources (latest OCR scan / ranking run), keyed by application.
    const rankedByApp = new Map<number, RankedRow>();
    ranked.forEach((r) => { if (r.application_id != null) rankedByApp.set(r.application_id, r); });
    const ocrByApp = new Map<number, DocUi>();
    docs.forEach((d) => { if (d.application_id != null) ocrByApp.set(d.application_id, d); });

    // Nothing in the CSV is ever blank: every empty value falls back to "-".
    const val = (value: unknown) => {
      if (value === null || value === undefined) return "-";
      if (typeof value === "string" && !value.trim()) return "-";
      return value;
    };
    const pesoVal = (value: number | null | undefined) => (value == null ? "-" : `${Number(value)}`);
    const unwrap = <T,>(v: T | T[] | null | undefined): T | null =>
      Array.isArray(v) ? v[0] ?? null : v ?? null;

    downloadCsv(
      "ched-forms-with-ranking.csv",
      [...rowsToExport]
        .sort((a, b) =>
          (savedRankings.find((r) => r.application_id === a.application_id)?.ranking_position ?? 9999) -
          (savedRankings.find((r) => r.application_id === b.application_id)?.ranking_position ?? 9999))
        .map((c: ChedForm) => {
          const app = unwrap(c.scholarship_applications);
          const sp = unwrap(app?.scholarship_programs);
          const sa = unwrap(app?.student_accounts);
          const saving = savedRankings.find((r) => r.application_id === c.application_id);
          const live = rankedByApp.get(c.application_id);
          const ocr = ocrByApp.get(c.application_id);

          const incomeUsed = live?.income_used ?? ocr?.income_used ?? null;
          const incomeSource = live?.income_source ?? ocr?.income_source ?? null;
          const incomeDelta = live?.income_delta ?? ocr?.income_delta ?? null;
          const ocrPct = live?.ocr_match_pct ?? ocr?.match?.align_pct ?? null;
          const ocrStatus = live?.ocr_status ?? ocr?.match?.status ?? null;
          const needScore = live?.financial_need_score ?? ocr?.need_score ?? null;
          return {
            // --- ranking result (the executed ranking) ---
            rank: val(saving?.ranking_position),
            priority_score: val(saving?.priority_score),
            prediction: val(saving?.prediction_result),
            ranking_generated: val(saving?.generated_date?.slice(0, 19).replace("T", " ")),
            "high_need_probability": val(live?.probability ?? "-"),

            // --- applicant (CHED form input - every table column) ---
            ched_form_id: val(c.ched_form_id),
            application_id: val(c.application_id),
            student_number: val(sa?.student_number ?? c.student_id),
            last_name: val(sa?.last_name ?? c.last_name),
            given_name: val(sa?.given_name ?? c.given_name),
            middle_name: val(sa?.middle_name ?? c.middle_name),
            ext_name: val(sa?.ext_name ?? c.ext_name),
            sex: val(sa?.sex ?? c.sex),
            birthdate: val(sa?.birthdate ?? c.birthdate),
            program: val(sa?.program_name ?? c.complete_program_name),
            year_level: val(sa?.year_level ?? c.year_level),
            father_name: val(c.father_name),
            mother_name: val(c.mother_name),
            street_barangay: val(c.street_barangay),
            zipcode: val(c.zipcode),
            disability: val(c.disability),
            indigenous_people_group: val(c.indigenous_people_group),
            contact_number: val(c.contact_number),
            email_address: val(c.email_address),
            shs_gwa: val(c.shs_gwa),
            college_gpa: val(c.college_gpa),
            form_submitted: val((c.created_at || "").slice(0, 10)),

            // --- application context ---
            scholarship_name: val(sp?.scholarship_name),
            application_status: val(app?.application_status),
            application_date: val((app?.application_date || "").slice(0, 10)),

            // --- OCR of the uploaded ITR (data preprocessing) ---
            itr_uploaded: c.income_tax_return ? "Yes" : "No",
            itr_file_path: val(c.income_tax_return),
            declared_income: pesoVal(c.annual_income_family),
            ocr_income: pesoVal(ocr?.ocr_value ?? live?.ocr_income),
            ocr_match_pct: val(ocrPct),
            ocr_match_status: val(ocrStatus),
            ocr_confidence: val(ocr?.confidence),
            extraction_method: val(ocr?.method ?? live?.income_source),
            income_delta: val(incomeDelta != null ? Number(incomeDelta) : null),
            income_used: pesoVal(incomeUsed),
            income_source: val(incomeSource),
            financial_need_score: val(needScore),
          };
        }),
    );
    setMessage(`Exported ${rowsToExport.length} CHED form(s) with their executed ranking, OCR and preprocessing details (no empty cells).`);
    toast.success(`Exported ${rowsToExport.length} ranked CHED form(s).`);
  }

  function exportRankedCsv() {
    if (!viewRanked.length) { setError("Run the ranking first."); return; }
    downloadCsv("ai-ranking.csv", viewRanked.map((r, i) => ({
      rank: i + 1,
      application_id: r.application_id,
      student_name: r.student_name,
      student_number: r.student_number,
      scholarship: r.scholarship,
      program: r.program ?? "",
      declared_income: r.declared_income ?? "",
      ocr_income: r.ocr_income ?? "",
      income_used: r.income_used ?? r.declared_income ?? "",
      income_source: r.income_source ?? "",
      income_delta: r.income_delta ?? "",
      ocr_match_pct: r.ocr_match_pct ?? "",
      ocr_status: r.ocr_status,
      itr_trust: r.itr_trust ?? "",
      itr_name: r.itr_name ?? "",
      itr_name_status: r.itr_name_status ?? "",
      rank_score: r.rank_score ?? "",
      income_need_pct: r.income_need_pct ?? "",
      ocr_match_score: r.ocr_match_score ?? "",
      financial_need_score: r.financial_need_score,
      priority_score: r.priority_score,
      prediction: r.prediction,
      probability: r.probability ?? "",
      year_level: r.year_level ?? "",
      sex: r.sex ?? "",
      itr_path: r.itr_path ?? "",
      itr_path_p2: r.itr_path_p2 ?? "",
    })));
    setMessage(`Exported AI ranking CSV (${viewRanked.length} row(s)).`);
    toast.success(`Exported AI ranking CSV (${viewRanked.length} row(s)).`);
  }

  function handleProgramChange(value: string) {
    const id = value ? Number(value) : null;
    setSelectedProgramId(id);
    // Ranked rows and OCR documents are POOLED per program - changing the run
    // target must not wipe the other programs' results (the chips own the
    // display). Follow the selection when that program is already ranked.
    if (id != null && programCounts.has(id)) setDisplayProgramId(id);
    // Run-scoped state (the previous run's analytics + logs) still resets.
    setOcrAnalytics(null);
    setTrainInfo(null);
    setLogLines([]);
    logLinesRef.current = [];
    setLastRun(null);
    setProgress({ done: 0, total: 0 });
    setExpanded(null);
    setMessage("");
    setError("");
  }

  if (loading) return <Spinner label="Loading ranking data..." color="maroon" />;

  const phaseLabel: Record<Phase, string> = {
    scanning: "AI OCR is reading the uploaded ITR images",
    training: "Training the Random Forest classifier and regressor",
    ranking: "Ranking applicants by financial need",
    saving: "Saving the ranking for CHED review",
  };
  const liveRankedRows = viewRanked.filter((row) => !row.savedResultOnly);
  const declaredIncomeValues = liveRankedRows.map((row) => row.declared_income);
  const ocrIncomeValues = liveRankedRows.map((row) => row.ocr_income);
  const declaredIncomeCount = declaredIncomeValues.filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0,
  ).length;
  const rankedIncomeBins = incomeDistribution(declaredIncomeValues);
  const ocrIncomeBins = incomeDistribution(ocrIncomeValues);
  const maxRankedIncomePct = Math.max(
    ...rankedIncomeBins.map((bin) => bin.pct),
    ...ocrIncomeBins.map((bin) => bin.pct),
    1,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#241012]">Machine Learning Ranking</h1>
          <p className="mt-1 text-xs text-[#8B7376]">
            OCR &middot; scikit-learn &middot; Supabase &mdash; scans every ITR, then ranks the applicants.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportChedFormsCsv}
            disabled={!chedForms.length}
            className="rounded-xl border border-[#7B1113]/30 px-4 py-2.5 text-xs font-bold text-[#7B1113] transition hover:bg-[#7B1113]/5 disabled:opacity-40"
          >
            &#11015; Export CHED Forms CSV
          </button>
          {savedCount > 0 && (
            <>
              <label className="sr-only" htmlFor="delete-saved-ranking-program">
                Select a program whose saved ranking to delete
              </label>
              <select
                id="delete-saved-ranking-program"
                value={effectiveDeleteProgramId ?? ""}
                onChange={(event) => setDeleteProgramId(Number(event.target.value))}
                disabled={savedBusy || !savedProgramOptions.length}
                className="max-w-56 rounded-xl border border-red-200 bg-white px-3 py-2.5 text-xs font-semibold text-[#6B5458] disabled:opacity-50"
                title="Choose which program's saved ranking to delete"
              >
                {savedProgramOptions.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.name} ({program.count})
                  </option>
                ))}
              </select>
              <button
                onClick={deleteSavedRanking}
                disabled={savedBusy || !selectedDeleteProgram}
                className="rounded-xl border border-red-200 px-4 py-2.5 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-40"
                title={
                  selectedDeleteProgram
                    ? `Deletes only ${selectedDeleteProgram.name}'s saved ranking; other programs are kept`
                    : "No program-linked saved ranking is available to delete"
                }
              >
                &#128465; {savedBusy
                  ? "Deleting..."
                  : selectedDeleteProgram
                    ? `Delete saved ranking (${selectedDeleteProgram.count})`
                    : `Delete saved ranking (${savedCount})`}
              </button>
            </>
          )}
        </div>
      </div>

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-[#7B1113]/20 bg-[#7B1113]/[0.04] px-4 py-3 text-xs font-medium text-[#7B1113] shadow-sm">
          <span className="mt-px inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#7B1113] text-[9px] font-bold text-white">&#10003;</span>
          {message}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <span className="mt-px inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-600 text-[9px] font-bold text-white">!</span>
          {error}
        </div>
      )}
      {lastRun && (lastRun.mode === "scan" || Boolean(lastRun.error)) && (
        <section className="overflow-hidden rounded-xl border border-[#7B1113]/20 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F5] px-4 py-3">
            <div>
              <p className="text-xs font-bold text-[#241012]">
                Latest {lastRun.mode === "scan" ? "OCR scan" : lastRun.mode === "train" ? "training" : "ranking"} run
                <span className={`ml-2 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                  lastRun.error ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
                }`}>
                  {lastRun.error ? "failed" : "finished"}
                </span>
              </p>
              <p className="mt-0.5 text-[10px] text-[#6B5458]">
                {lastRun.finishedAt} &middot; {lastRun.logs.length} captured log lines
                {lastRun.error ? ` · ${lastRun.error}` : ""}
              </p>
            </div>
            <button
              onClick={() => setShowStandaloneLog((value) => !value)}
              className="rounded-lg border border-[#7B1113]/30 px-3 py-1.5 text-[10px] font-bold text-[#7B1113] hover:bg-[#7B1113]/5"
            >
              {showStandaloneLog ? "Hide full log" : "Show full log"}
            </button>
          </div>
          {showStandaloneLog && (
            <div className="max-h-96 overflow-y-auto bg-[#241012] p-3 font-mono text-[10px] leading-relaxed text-[#F3E9EA]">
              {lastRun.logs.map((line, index) => (
                <p key={index} className={line.stderr ? "text-[#FF9A9A]" : undefined}>
                  {line.t != null ? <span className="text-[#8B7376]">[{line.t.toFixed(1)}s] </span> : null}
                  {line.msg}
                </p>
              ))}
              {lastRun.logs.length === 0 && <p className="text-[#8B7376]">No log lines were captured.</p>}
            </div>
          )}
        </section>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
        {/* Card header - same shape as Documents Viewer: title + counts on the
            left, the program <select> on the right where its student select sits. */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#241012]/[0.07] bg-gradient-to-r from-[#FAF7F5] to-white px-5 py-4">
          <div>
            <p className="text-sm font-bold text-[#241012]">AI OCR + Random Forest Ranking</p>
            <p className="mt-0.5 text-[11px] text-[#6B5458]">
              OCR reads each ITR linked to this program&rsquo;s applicants, then the trained Random Forest ranks them &middot;{" "}
              <span className="font-semibold text-[#7B1113]">Highest predicted priority ranks first; lower income breaks ties</span>
              {selectedProgramId && (
                <>
                  {" \u00b7 "}
                  <span className="font-semibold text-emerald-700">
                    {pendingByProgram[selectedProgramId] || 0} pending ready
                  </span>
                </>
              )}
            </p>
          </div>
          <label className="text-xs font-semibold text-[#241012]">
            Step 1 &middot; Scholarship program <span className="text-[#7B1113]">*</span>
            <select
              value={selectedProgramId ?? ""}
              onChange={(e) => handleProgramChange(e.target.value)}
              disabled={!!busy}
              className="mt-1 block w-full rounded-xl border border-[#241012]/10 bg-white px-3.5 py-2.5 text-xs outline-none transition focus:border-[#7B1113] focus:ring-4 focus:ring-[#7B1113]/10 disabled:cursor-not-allowed disabled:bg-[#F3EEEB] sm:min-w-[340px]"
            >
              <option value="">Choose a scholarship program...</option>
              {programs.map((p) => (
                <option key={p.scholarship_id} value={p.scholarship_id}>
                  {p.scholarship_name} ({pendingByProgram[p.scholarship_id] || 0} pending)
                  {programCounts.get(p.scholarship_id)
                    ? ` \u00b7 \u2713 ranked ${programCounts.get(p.scholarship_id)}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Control row - Step 2 runs the pipeline. Delete / Export moved up to the
            page header so this row stays one clean line. */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#241012]/[0.07] bg-[#FAF7F5]/60 px-5 py-3">
          <span
            className="inline-flex h-6 items-center rounded-full border border-red-300 bg-red-50 px-3 text-[10px] font-bold text-red-700"
            title="Admin prepares the ranking - only CHED users can give the final Approve / Not Approve decision"
          >
            Final approve: CHED only
          </span>
          <span className="inline-flex h-6 items-center rounded-full bg-[#241012]/[0.06] px-2.5 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">
            Step 2
          </span>
          <button
            onClick={() => runPipeline(selectedProgramId ? "rank" : "train")}
            disabled={
              !!busy ||
              (selectedProgramId
                ? !pendingByProgram[selectedProgramId]
                : !histFile)
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7B1113] to-[#540111] px-4 py-2 text-xs font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
            title={
              selectedProgramId
                ? histFile
                  ? "Scans this program's ITRs, trains a fresh model from the uploaded file only, then ranks applicants with that same model."
                  : "Runs the OCR scan of every ITR, then the Random Forest ranking."
                : histFile
                  ? "Runs file-only training and displays training analytics; choose a program afterward to scan ITRs and rank applicants."
                  : "Upload a training file or choose a scholarship program."
            }
          >
            <span aria-hidden>&#9654;</span>
            {busy === "rank"
              ? histFile
                ? "Training file + ranking..."
                : "Executing OCR + Random Forest..."
              : busy === "train"
                ? "Training uploaded data..."
                : selectedProgramId
                  ? histFile
                    ? `Train file + Execute AI Ranking (${pendingByProgram[selectedProgramId] || 0})`
                    : `Execute AI Ranking (${pendingByProgram[selectedProgramId] || 0} pending)`
                  : histFile
                    ? "Execute Training Data"
                    : "Upload training data or select a program"}
          </button>
          <span className="ml-auto text-[11px] text-[#6B5458]">
            {selectedProgramId ? (
              <>
                {histFile
                  ? <>Trains on the uploaded file, scans &amp; ranks <b className="text-[#7B1113]">{pendingByProgram[selectedProgramId] || 0}</b> pending application(s) of this program.</>
                  : <>Scans &amp; ranks only <b className="text-[#7B1113]">{pendingByProgram[selectedProgramId] || 0}</b> pending application(s) of this program.</>}
              </>
            ) : histFile ? (
              <>No program selected: this runs uploaded-file training and its analytics only. Choose a program afterward to run OCR + applicant ranking.</>
            ) : (
              <>
                <b className="text-[#7B1113]">{pendingCount}</b> pending application(s) across all programs &mdash;
                upload the training file or pick a program in Step 1.
              </>
            )}
          </span>
        </div>

        {/* How it works - short rules, collapsed behind a Show/Hide toggle. */}
        <div className="bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#7B1113]">How this ranking works</p>
            <button
              type="button"
              onClick={() => setShowHowItWorks((v) => !v)}
              aria-expanded={showHowItWorks}
              className="rounded-lg border border-[#7B1113]/30 px-2.5 py-1 text-[10px] font-bold text-[#7B1113] transition hover:bg-[#7B1113]/5"
            >
              {showHowItWorks ? "Hide \u25B2" : "Show \u25BC"}
            </button>
          </div>
          {showHowItWorks && (
            <div className="mt-2 grid gap-2 text-[11px] leading-5 text-[#6B5458] sm:grid-cols-3">
              <p className="rounded-lg bg-[#FAF7F5]/70 px-3 py-2">
                <b className="text-[#241012]">1. Trained model decides priority</b>
                <br />
                The Random Forest predicts priority from annual family income &mdash; the OCR-read ITR amount when readable, otherwise the declared figure.
              </p>
              <p className="rounded-lg bg-[#FAF7F5]/70 px-3 py-2">
                <b className="text-[#241012]">2. OCR checks the ITR independently</b>
                <br />
                OCR reads ITRs by content and uses its amount for ranking (declared stays as audit). A Page&nbsp;1 Item&nbsp;8 name mismatch ranks the applicant last, like no ITR.
              </p>
              <p className="rounded-lg bg-[#FAF7F5]/70 px-3 py-2">
                <b className="text-[#241012]">3. The saved model is reused</b>
                <br />
                A deployed model is loaded instead of retraining. Verified proof (ITR or Barangay Certificate) ranks first, then the composite score (RF priority + income need).
              </p>
            </div>
          )}
          <p className="mt-2 text-[11px] leading-5 text-[#6B5458]">
            <b className="text-[#7B1113]">Official note:</b> Admin runs the OCR + Random Forest and prepares the CHED
            forms &mdash; <b className="text-[#241012]">the final Approve / Not Approve decision is CHED only</b>.
          </p>
        </div>
      </div>

      {histFile && (
      <div className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#241012]/[0.07] bg-gradient-to-r from-[#FAF7F5] to-white px-5 py-4">
          <div>
            <p className="text-sm font-bold text-[#241012]">Machine learning train data</p>
            <p className="mt-0.5 text-[11px] text-[#6B5458]">
              Upload the PSA FIES workbook (or the school&rsquo;s past applications). With no program selected,
              the main action runs file-only training and shows its analytics. With a program selected, the main
              action trains from <b className="text-[#241012]">this uploaded file only</b>, scans linked ITRs,
              then ranks those applicants using that same freshly-trained model.
              <b className="text-[#241012]"> The separate Execute Training Data button remains available for training-only runs.</b>
              <br />
              Reads <code className="rounded bg-[#241012]/[0.05] px-1">TOINC</code> (annual family income) &rarr; exactly the <b className="text-[#241012]">5 notebook features</b> (annual income, monthly equivalent, TRAIN tax-exempt &le;&nbsp;250k, CHED ceiling &le;&nbsp;400k, income bracket), target <code className="rounded bg-[#241012]/[0.05] px-1">NPCINC &le; 4</code>. <code className="rounded bg-[#241012]/[0.05] px-1">TOINC</code> and <code className="rounded bg-[#241012]/[0.05] px-1">NPCINC</code> are required on every row for Colab-aligned training. Same code, same columns as <code className="rounded bg-[#241012]/[0.05] px-1">spc_scholarship_ml_training.py</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => runPipeline("train")}
              disabled={!!busy || !histFile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7B1113] to-[#540111] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
              title={
                histFile
                  ? "Trains the Random Forest directly on your uploaded file, then deploys that model for the main Execute AI Ranking (OCR + ITR / annual income) - no program selection needed"
                  : "Upload a CSV / Excel file first - it becomes the training set for the deployed model."
              }
            >
              <span aria-hidden>&#9654;</span>
              {busy === "train" ? "Training data..." : "Execute Training Data"}
            </button>
            <input
              ref={histInputRef}
              type="file"
              accept=".csv,.xlsx"
              aria-label="Upload training CSV or Excel file"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadHistFile(f);
              }}
            />
            <button
              onClick={() => histInputRef.current?.click()}
              disabled={histBusy}
              className="rounded-xl bg-[#7B1113] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-[#540111] disabled:opacity-50"
            >
              {histBusy ? "Saving..." : histFile ? "Replace file" : "Upload CSV / Excel"}
            </button>
            {histFile && (
              <button
                onClick={removeHistFile}
                disabled={histBusy}
                className="rounded-xl border border-[#7B1113]/30 px-4 py-2.5 text-xs font-bold text-[#7B1113] transition hover:bg-[#7B1113]/5 disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        <div className="bg-[#FAF7F5]/60 px-5 py-2.5 text-[11px] leading-5 text-[#6B5458]">
          {histError ? (
            <span className="font-semibold text-red-600">{histError}</span>
          ) : histFile ? (
            <span>
              Using <b className="text-[#241012]">{histFile.name}</b> ({Math.max(1, Math.round(histFile.size / 1024))} KB)
              {histFile.updated_at ? ` \u00b7 updated ${new Date(histFile.updated_at).toLocaleDateString("en-PH")}` : ""}
              {" \u00b7 "}used to train the model; with a program selected, the main action trains from this file and ranks applicants in the same run{" "}
              <span className="text-[#7B1113]">
                &mdash; watch the scan log for &quot;Loaded N historical training row(s)&quot; to confirm this file was read.
              </span>
            </span>
          ) : (
            <span>
              No file uploaded &mdash; the bundled sample ({trainInfo?.n_csv ?? 20} rows) is used. The file is optional;
              training still runs without it.
            </span>
          )}
          {/* Row report for the upload: pila ka rows + naa ba'ng TOINC/NPCINC
              kada row. Counts only - the row values themselves never leave
              the server (backend/ml/rows_report.py). */}
          {histFile && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#241012]/[0.07] pt-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#7B1113]">Rows in file</span>
              {rowsBusy ? (
                <span className="animate-pulse">Counting rows&hellip;</span>
              ) : rowsError ? (
                <span className="font-semibold text-red-600">{rowsError}</span>
              ) : rowsInfo && rowsInfo.rows != null ? (
                <>
                  <span>
                    <b className="text-[#241012]">{rowsInfo.rows.toLocaleString()} rows</b>
                    {rowsInfo.sheet ? ` in sheet ${rowsInfo.sheet}` : ""} &middot; {rowsInfo.columns ?? "\u2014"} columns
                  </span>
                  <span className="rounded-md bg-white px-1.5 py-0.5 ring-1 ring-[#241012]/[0.06]">
                    TOINC <b className="text-[#241012]">{(rowsInfo.populated?.TOINC ?? 0).toLocaleString()}/{rowsInfo.rows.toLocaleString()}</b>
                  </span>
                  <span className="rounded-md bg-white px-1.5 py-0.5 ring-1 ring-[#241012]/[0.06]">
                    NPCINC <b className="text-[#241012]">{(rowsInfo.populated?.NPCINC ?? 0).toLocaleString()}/{rowsInfo.rows.toLocaleString()}</b>
                  </span>
                  {rowsInfo.populated?.FSIZE != null && (
                    <span className="rounded-md bg-white px-1.5 py-0.5 ring-1 ring-[#241012]/[0.06]">
                      FSIZE <b className="text-[#241012]">{rowsInfo.populated.FSIZE.toLocaleString()}</b>
                    </span>
                  )}
                  {rowsInfo.populated?.PERCAPITA != null && (
                    <span className="rounded-md bg-white px-1.5 py-0.5 ring-1 ring-[#241012]/[0.06]">
                      PERCAPITA <b className="text-[#241012]">{rowsInfo.populated.PERCAPITA.toLocaleString()}</b>
                    </span>
                  )}
                  <span>
                    train-ready <b className="text-[#241012]">{(rowsInfo.trainable_rows ?? 0).toLocaleString()}</b> row(s)
                    (TOINC + NPCINC both present)
                  </span>
                  {(rowsInfo.warnings || []).map((warning) => (
                    <span key={warning} className="font-semibold text-amber-700">
                      {warning}
                    </span>
                  ))}
                  <span className="text-[10px] text-[#8B7376]">
                    counts only &mdash; no row data is sent to the browser
                  </span>
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
      )}

      {(ocrAnalytics || trainInfo) && (
        <div className="grid gap-3 lg:grid-cols-2" aria-label="Training and ranking analytics">
          {trainInfo && (
            <section className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#241012]/[0.07] bg-[#FAF7F5]/70 px-4 py-3">
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#7B1113]">Training data + model analytics</h2>
                  <p className="mt-0.5 text-[10px] text-[#6B5458]">
                    {trainInfo.external ? "Loaded trained model" : "Model trained in this run"} &middot; {trainInfo.n_trees} trees &middot; seed {trainInfo.seed}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide ${
                  trainInfo.persisted ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-100 text-amber-800"
                }`}>
                  {trainInfo.persisted ? "saved model" : "runtime model"}
                </span>
              </div>
              <div className="space-y-3 p-4 text-[11px] leading-5 text-[#6B5458]">
                {trainInfo.import_accounting && (
                  <div
                    className="rounded-xl border border-[#241012]/[0.07] bg-[#FAF7F5]/60 p-3"
                    aria-label="Imported training file row flow"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-extrabold uppercase tracking-wide text-[#7B1113]">
                        Import file row flow
                      </p>
                      <span className="max-w-full truncate rounded-full border border-[#7B1113]/20 bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#7B1113]">
                        {trainInfo.import_accounting.file}
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      {[
                        {
                          label: "Rows read from file",
                          count: trainInfo.import_accounting.rows_read,
                          color: "bg-[#7B1113]/80",
                        },
                        {
                          label: "Duplicates removed",
                          count: trainInfo.import_accounting.duplicates_removed,
                          color: "bg-amber-500/80",
                        },
                        {
                          label: "Rows skipped (unusable)",
                          count: trainInfo.import_accounting.rows_skipped,
                          color: "bg-slate-400/80",
                        },
                        {
                          label: "Rows trained (Random Forest)",
                          count: trainInfo.import_accounting.rows_trained,
                          color: "bg-emerald-600/80",
                        },
                      ].map((bar) => {
                        const maxRows = Math.max(trainInfo.import_accounting!.rows_read, 1);
                        return (
                          <div key={bar.label} className="flex items-center gap-2">
                            <span className="w-44 shrink-0 text-[10px] font-semibold text-[#6B5458]">
                              {bar.label}
                            </span>
                            <span className="h-4 flex-1 overflow-hidden rounded-full bg-[#241012]/[0.06]">
                              <span
                                className={`block h-full rounded-full ${bar.color}`}
                                style={{
                                  width: `${Math.max(
                                    bar.count > 0 ? 3 : 0,
                                    Math.round((bar.count / maxRows) * 100)
                                  )}%`,
                                }}
                              />
                            </span>
                            <span className="w-14 text-right text-[10px] font-extrabold text-[#241012]">
                              {bar.count.toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-2 border-t border-[#241012]/[0.07] pt-1.5 text-[10px]">
                      {trainInfo.import_accounting.rows_read.toLocaleString()} read &rarr;{" "}
                      {trainInfo.import_accounting.duplicates_removed.toLocaleString()} duplicate(s)
                      {trainInfo.import_accounting.rows_skipped > 0 && (
                        <> + {trainInfo.import_accounting.rows_skipped.toLocaleString()} skipped</>
                      )}{" "}
                      removed &rarr; <b className="text-[#241012]">
                        {trainInfo.import_accounting.rows_trained.toLocaleString()} row(s) trained
                      </b>
                      {typeof trainInfo.import_accounting.rows_without_income === "number" &&
                        trainInfo.import_accounting.rows_without_income > 0 && (
                          <>
                            {" "}
                            ({trainInfo.import_accounting.rows_without_income.toLocaleString()} without
                            income, neutral need score)
                          </>
                        )}
                      .
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Training rows</p>
                    <p className="font-extrabold text-[#241012]">{trainInfo.n_samples.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Uploaded rows</p>
                    <p className="font-extrabold text-[#241012]">{(trainInfo.n_csv ?? 0).toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Income available</p>
                    <p className="font-extrabold text-[#241012]">
                      {trainInfo.dataset
                        ? `${trainInfo.dataset.with_income.toLocaleString()}/${trainInfo.dataset.total.toLocaleString()}`
                        : "\u2014"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Observed labels</p>
                    <p className="font-extrabold text-[#241012]">
                      {trainInfo.dataset?.label_sources?.observed_npcinc.toLocaleString() ?? "\u2014"}
                    </p>
                    <p>NPCINC target rows</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Priority class</p>
                    <p className="font-extrabold text-[#241012]">
                      {trainInfo.dataset?.target_classes
                        ? `${trainInfo.dataset.target_classes.priority.toLocaleString()} / ${trainInfo.dataset.target_classes.not_priority.toLocaleString()}`
                        : "\u2014"}
                    </p>
                    <p>priority / not priority</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Holdout rows</p>
                    <p className="font-extrabold text-[#241012]">
                      {trainInfo.evaluation?.available ? trainInfo.evaluation.n_test.toLocaleString() : "Not evaluated"}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg border border-[#241012]/[0.07] px-3 py-2">
                  <p className="font-semibold text-[#241012]">Model identity</p>
                  {trainInfo.model_id ? (
                    <code className="break-all text-[10px]">ID: {trainInfo.model_id}</code>
                  ) : (
                    <p className="font-semibold text-amber-800">
                      This older model has no saved ID, so a link to a specific training run cannot be confirmed.
                    </p>
                  )}
                  {trainInfo.trained_at && <p>Trained: {trainInfo.trained_at}</p>}
                  <p>
                    {trainInfo.feature_columns?.length ?? 0} input features &middot; {trainInfo.model_size_kb.toLocaleString()} KB
                    {trainInfo.model_params && (
                      <>
                        {" \u00b7 "}max depth {trainInfo.model_params.max_depth ?? "unlimited"}
                        {" \u00b7 "}min leaf {trainInfo.model_params.min_samples_leaf ?? "\u2014"}
                        {" \u00b7 "}min split {trainInfo.model_params.min_samples_split ?? "\u2014"}
                      </>
                    )}
                  </p>
                </div>
                <div>
                  <p className="mb-1 font-semibold text-[#241012]">Holdout evaluation</p>
                  {trainInfo.evaluation?.available ? (
                    <>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span>Observed NPCINC &le; 4 labels</span>
                      <span>Accuracy <b className="text-[#241012]">{fpct(trainInfo.accuracy, 1)}</b></span>
                      <span>Precision <b className="text-[#241012]">{fpct(trainInfo.precision, 1)}</b></span>
                      <span>Recall <b className="text-[#241012]">{fpct(trainInfo.recall, 1)}</b></span>
                      <span>F1 <b className="text-[#241012]">{fpct(trainInfo.f1, 1)}</b></span>
                      <span>ROC-AUC <b className="text-[#241012]">{fpct(trainInfo.roc_auc, 1)}</b></span>
                    </div>
                    {trainInfo.confusion_matrix && (
                      <p className="mt-1">
                        Confusion matrix (actual rows: not-priority, priority; columns: predicted not-priority, priority):{" "}
                        <b className="text-[#241012]">
                          [[{trainInfo.confusion_matrix[0]?.join(", ") ?? "\u2014"}], [{trainInfo.confusion_matrix[1]?.join(", ") ?? "\u2014"}]]
                        </b>
                      </p>
                    )}
                    </>
                  ) : (
                    <p className="font-semibold text-amber-800">
                      No observed NPCINC holdout labels; model-quality metrics are not available.
                    </p>
                  )}
                </div>
                {trainInfo.dataset && (
                  <div className="border-t border-[#241012]/[0.07] pt-2">
                    <p>
                      Data used: {trainInfo.dataset.sources.csv.toLocaleString()} uploaded &middot;{" "}
                      {trainInfo.dataset.sources.synthetic.toLocaleString()} generated &middot;{" "}
                      {trainInfo.dataset.sources.real.toLocaleString()} applicant rows
                      {trainInfo.dataset.label_sources && (
                        <> &middot; {trainInfo.dataset.label_sources.derived_proxy.toLocaleString()} proxy-labeled rows</>
                      )}
                    </p>
                    <p>
                      Training labels: {trainInfo.dataset.label_sources?.observed_npcinc.toLocaleString() ?? "\u2014"} observed NPCINC
                      {" \u00b7 "}{trainInfo.dataset.label_sources?.derived_proxy.toLocaleString() ?? "\u2014"} proxy labels
                    </p>
                    {trainInfo.dataset.income && (
                      <p>
                        Annual family income min <b className="text-[#241012]">{peso(trainInfo.dataset.income.min)}</b>
                        {" \u00b7 "}mean <b className="text-[#241012]">{peso(trainInfo.dataset.income.mean)}</b>
                        {" \u00b7 "}p25 <b className="text-[#241012]">{peso(trainInfo.dataset.income.p25)}</b>
                        {" \u00b7 "}median <b className="text-[#241012]">{peso(trainInfo.dataset.income.median)}</b>
                        {" \u00b7 "}p75 <b className="text-[#241012]">{peso(trainInfo.dataset.income.p75)}</b>
                        {" \u00b7 "}max <b className="text-[#241012]">{peso(trainInfo.dataset.income.max)}</b>
                      </p>
                    )}
                    {trainInfo.dataset.priority_flags && (
                      <p className="mt-1">
                        Priority flags in training rows:{" "}
                        {Object.entries(trainInfo.dataset.priority_flags)
                          .map(([name, count]) => `${name.replace(/_/g, " ")} ${count.toLocaleString()}`)
                          .join(" \u00b7 ")}
                      </p>
                    )}
                    {trainInfo.dataset.need_mean != null && (
                      <p>
                        Mean training financial-need score: <b className="text-[#241012]">{trainInfo.dataset.need_mean.toFixed(1)}/100</b>
                      </p>
                    )}
                    {trainInfo.dataset.histogram && trainInfo.dataset.histogram.length > 0 && (
                      <div className="mt-2 flex items-end gap-1" aria-label="Training income distribution">
                        {(() => {
                          const hist = trainInfo.dataset!.histogram!;
                          const maxPct = Math.max(...hist.map((bin) => bin.pct), 1);
                          return hist.map((bin) => (
                            <span
                              key={bin.label}
                              className="flex w-9 flex-col items-center gap-0.5"
                              title={`${bin.label}: ${bin.count} rows (${bin.pct}%)`}
                            >
                              <span className="text-[9px] font-semibold">{bin.count}</span>
                              <span
                                className="w-full rounded-t bg-[#7B1113]/70"
                                style={{ height: `${Math.max(4, Math.round((bin.pct / maxPct) * 26))}px` }}
                              />
                              <span className="whitespace-nowrap text-[8px] leading-none">{bin.label}</span>
                            </span>
                          ));
                        })()}
                      </div>
                    )}
                  </div>
                )}
                {Object.keys(trainInfo.feature_importance || {}).length > 0 && (
                  <div className="border-t border-[#241012]/[0.07] pt-2">
                    <p className="mb-1 font-semibold text-[#241012]">Feature importance (trained forest)</p>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {Object.entries(trainInfo.feature_importance)
                        .sort((a, b) => b[1] - a[1])
                        .map(([name, value]) => (
                          <span key={name}>
                            {name.replace(/_/g, " ")} <b className="text-[#241012]">{(value * 100).toFixed(1)}%</b>
                          </span>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {(displayOcrAnalytics || resultPrograms.length > 0) && (() => {
            const ocrAnalytics = displayOcrAnalytics;
            const trainInfo = displayAnalyticsTrainInfo;
            const isOcrOnlyRun = displayAnalyticsMode === "scan" ||
              (busy === "scan" && ocrAnalyticsProgramId === effectiveDisplayId);
            if (!ocrAnalytics) {
              return (
                <section className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
                  <div className="border-b border-[#241012]/[0.07] bg-[#FAF7F5]/70 px-4 py-3">
                    <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#7B1113]">
                      AI ranking + ITR/OCR analytics
                    </h2>
                  </div>
                  <p className="p-4 text-[11px] leading-5 text-[#6B5458]">
                    No saved OCR analytics for {displayProgramName || "this program"} yet. Run AI Ranking for this program to generate its analytics.
                  </p>
                </section>
              );
            }
            return (
            <section className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#241012]/[0.07] bg-[#FAF7F5]/70 px-4 py-3">
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#7B1113]">AI ranking + ITR/OCR analytics</h2>
                  <p className="mt-0.5 text-[10px] text-[#6B5458]">
                    {Number(ocrAnalytics.documents_scanned ?? ocrAnalytics.applicants_total ?? 0).toLocaleString()} scanned proof document(s) (ITR/Barangay) &middot;{" "}
                    {Number(ocrAnalytics.linked_to_application ?? ocrAnalytics.applicants_total ?? 0).toLocaleString()} linked application(s) &middot;{" "}
                    {Number(ocrAnalytics.skipped_documents ?? 0).toLocaleString()} skipped &middot;{" "}
                    {Number(ocrAnalytics.scan_seconds ?? 0) > 0 ? `${Number(ocrAnalytics.scan_seconds).toFixed(1)}s` : "saved run"}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide ${
                  trainInfo?.model_id
                    ? "bg-emerald-500/10 text-emerald-700"
                    : isOcrOnlyRun
                      ? "bg-[#241012]/[0.06] text-[#6B5458]"
                      : "bg-amber-100 text-amber-800"
                }`}>
                  {trainInfo?.model_id
                    ? "model link confirmed"
                    : isOcrOnlyRun
                      ? "OCR scan only"
                      : "model link not confirmed"}
                </span>
              </div>
              <div className="space-y-3 p-4 text-[11px] leading-5 text-[#6B5458]">
                {ranked.length > 0 && (
                  <div className="rounded-lg border border-[#7B1113]/15 bg-[#7B1113]/[0.03] p-3 text-[10px] text-[#6B5458]">
                    <span className="font-extrabold uppercase tracking-wide text-[#7B1113]">Overall (all programs): </span>
                    <b className="text-[#241012]">{ranked.length}</b> ranked applicants
                    {" · "}<b className="text-[#241012]">{new Set(ranked.map((r) => resolveProgramId(r, programs)).filter((v): v is number => typeof v === "number")).size}</b> programs
                    {" · "}<b className="text-[#241012]">{ranked.filter((r) => r.ocr_income != null).length}</b> with OCR income read
                    {" · "}<b className="text-[#241012]">{ranked.filter((r) => r.ocr_match_pct != null && Math.abs((r.ocr_match_pct ?? 0) - 100) < 0.001).length}</b> exact OCR matches
                    <span className="ml-1 text-[#8B7376]">· showing per-program analytics: <b className="text-[#241012]">{displayProgramName || "selected program"}</b></span>
                  </div>
                )}
                {ocrAnalytics.applicants_total != null && (
                  <div className="rounded-lg border border-[#241012]/[0.07] p-3" aria-label="Ranking coverage of pending applications">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#241012]">Ranking coverage &mdash; every pending application</p>
                      <p>
                        <b className="text-[#241012]">{ocrAnalytics.applicants_total}</b> pending ranked &middot;{" "}
                        <b className="text-[#241012]">{ocrAnalytics.applicants_with_itr ?? 0}</b> with proof (ITR/Barangay) &middot;{" "}
                        <b className="text-[#241012]">{ocrAnalytics.applicants_without_itr ?? 0}</b> without proof (last)
                      </p>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {[
                        { label: "Pending applications ranked", count: ocrAnalytics.applicants_total, color: "bg-[#7B1113]/75" },
                        { label: "ITR uploaded (OCR-verifiable)", count: ocrAnalytics.applicants_with_itr ?? 0, color: "bg-emerald-600/75" },
                        { label: "No ITR \u2014 ranked last", count: ocrAnalytics.applicants_without_itr ?? 0, color: "bg-amber-500/75" },
                      ].map((bar) => {
                        const maxCount = Math.max(ocrAnalytics.applicants_total || 1, 1);
                        return (
                          <div key={bar.label} className="flex items-center gap-2">
                            <span className="w-44 shrink-0 text-[10px]">{bar.label}</span>
                            <span className="h-3.5 flex-1 overflow-hidden rounded-full bg-[#241012]/[0.06]">
                              <span
                                className={`block h-full rounded-full ${bar.color}`}
                                style={{ width: `${Math.max(2, Math.round((bar.count / maxCount) * 100))}%` }}
                              />
                            </span>
                            <span className="w-8 text-right text-[10px] font-bold text-[#241012]">{bar.count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {trainInfo?.model_id ? (
                  <div className="rounded-lg border border-emerald-700/20 bg-emerald-50/60 px-3 py-2">
                    <p className="font-semibold text-[#241012]">Same model ID as the training analytics</p>
                    <code className="break-all text-[10px]">{trainInfo.model_id}</code>
                  </div>
                ) : isOcrOnlyRun ? (
                  <p className="rounded-lg border border-[#241012]/[0.07] bg-[#FAF7F5] px-3 py-2">
                    This run scanned ITRs only; no AI ranking model was used.
                  </p>
                ) : (
                  <p className="rounded-lg border border-amber-700/20 bg-amber-50 px-3 py-2 font-semibold text-amber-900">
                    The ranking run has no model ID, so it cannot be verified against a specific training result.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">ITR income detected</p>
                    <p className="font-extrabold text-[#241012]">{ocrAnalytics.income_detected}/{ocrAnalytics.documents_scanned}</p>
                    <p>{pct(ocrAnalytics.detection_rate_pct)}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Declared income received</p>
                    <p className="font-extrabold text-[#241012]">{ocrAnalytics.declared_income_available}/{ocrAnalytics.linked_to_application}</p>
                    <p>Linked scanned applications</p>
                  </div>
                  <div className={`rounded-lg p-2 ${ocrAnalytics.scan_failures ? "bg-red-50" : "bg-[#FAF7F5]"}`}>
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">OCR scan errors</p>
                    <p className={`font-extrabold ${ocrAnalytics.scan_failures ? "text-red-700" : "text-[#241012]"}`}>{ocrAnalytics.scan_failures}</p>
                    <p>{ocrAnalytics.income_not_detected} scanned, no income read</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Compared</p>
                    <p className="font-extrabold text-[#241012]">{ocrAnalytics.comparable}</p>
                    <p>OCR read + declared income</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Exact matches</p>
                    <p className="font-extrabold text-[#241012]">{ocrAnalytics.exact_matches}/{ocrAnalytics.comparable}</p>
                    <p>Exact match rate {pct(ocrAnalytics.match_rate_pct)}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Mismatches</p>
                    <p className="font-extrabold text-[#241012]">{ocrAnalytics.mismatches}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Average income alignment</p>
                    <p className="font-extrabold text-[#241012]">{pct(ocrAnalytics.typed_accuracy_pct ?? ocrAnalytics.avg_align_pct)}</p>
                    <p>OCR compared with declared income</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Mean OCR confidence</p>
                    <p className="font-extrabold text-[#241012]">
                      {ocrAnalytics.avg_confidence == null ? "N/A (saved run)" : pct(ocrAnalytics.avg_confidence * 100)}
                    </p>
                    <p>Detected text lines (full detail on live browser scan)</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF7F5] p-2">
                    <p className="text-[9px] font-bold uppercase text-[#8B7376]">Income-read confidence</p>
                    <p className="font-extrabold text-[#241012]">
                      {ocrAnalytics.income_confidence_mean == null ? "N/A (saved run)" : pct(ocrAnalytics.income_confidence_mean * 100)}
                    </p>
                    <p>Only documents with an extracted income</p>
                  </div>
                </div>
                <div className="rounded-lg border border-[#241012]/[0.07] p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-semibold text-[#241012]">Applicant annual family income distribution</p>
                    <p>Declared income: {declaredIncomeCount}/{liveRankedRows.length} &middot; OCR income: {ocrAnalytics.income_detected}</p>
                  </div>
                  {liveRankedRows.length > 0 ? (
                    <div className="mt-2 space-y-2">
                      {[
                        { label: "Declared income (audit)", bins: rankedIncomeBins, color: "bg-[#7B1113]/75" },
                        { label: "ITR OCR read", bins: ocrIncomeBins, color: "bg-emerald-600/75" },
                      ].map((series) => (
                        <div key={series.label}>
                          <p className="mb-1 text-[10px] font-semibold">{series.label}</p>
                          <div className="flex items-end gap-1">
                            {series.bins.map((bin) => (
                              <div key={bin.label} className="flex min-w-0 flex-1 flex-col items-center gap-0.5" title={`${bin.label}: ${bin.count} applicants`}>
                                <span className="text-[9px] font-semibold text-[#241012]">{bin.count}</span>
                                <span className={`w-full rounded-t ${series.color}`} style={{ height: `${Math.max(3, Math.round((bin.pct / maxRankedIncomePct) * 32))}px` }} />
                                <span className="whitespace-nowrap text-[8px]">{bin.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-amber-800">Ranking applicant income details were not saved or are unavailable in this run.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#241012]/[0.07] pt-2">
                  <span>Applicants ranked <b className="text-[#241012]">{liveRankedRows.length}</b></span>
                  <span>High need <b className="text-[#241012]">{liveRankedRows.filter((row) => row.prediction === "High Need").length}</b></span>
                  <span>Low need <b className="text-[#241012]">{liveRankedRows.filter((row) => row.prediction === "Low Need").length}</b></span>
                  <span>Mean model priority <b className="text-[#241012]">
                    {liveRankedRows.length
                      ? `${(liveRankedRows.reduce((total, row) => total + row.priority_score, 0) / liveRankedRows.length).toFixed(1)}%`
                      : "\u2014"}
                  </b></span>
                  <span>Average probability <b className="text-[#241012]">
                    {(() => {
                      const probabilities = liveRankedRows
                        .map((row) => row.probability)
                        .filter((probability): probability is number => probability != null);
                      return probabilities.length
                        ? fpct(probabilities.reduce((total, probability) => total + probability, 0) / probabilities.length)
                        : "\u2014";
                    })()}
                  </b></span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#241012]/[0.07] pt-2">
                  <span>Documents in bucket <b className="text-[#241012]">{ocrAnalytics.documents_in_bucket}</b></span>
                  <span>Unlinked <b className="text-[#241012]">{ocrAnalytics.unlinked}</b></span>
                  <span>OCR cache hits <b className="text-[#241012]">{ocrAnalytics.cache_hits ?? 0}</b></span>
                  <span>OCR time <b className="text-[#241012]">{(ocrAnalytics.total_ocr_ms / 1000).toFixed(1)}s</b></span>
                  <span>Engine load <b className="text-[#241012]">{(ocrAnalytics.engine_load_ms / 1000).toFixed(1)}s</b></span>
                  <span>Mean income-need score <b className="text-[#241012]">{ocrAnalytics.avg_need_score == null ? "\u2014" : `${ocrAnalytics.avg_need_score.toFixed(1)}/100`}</b></span>
                  <span>OCR engine <b className="text-[#241012]">{String(ocrAnalytics.engine.engine ?? "unavailable")}</b></span>
                  <span>Runtime <b className="text-[#241012]">{String(ocrAnalytics.engine.runtime ?? ocrAnalytics.engine.provider ?? ocrAnalytics.engine.status ?? "unavailable")}</b></span>
                  {ocrAnalytics.engine.provider != null && (
                    <span>Provider <b className="text-[#241012]">{String(ocrAnalytics.engine.provider)}</b></span>
                  )}
                </div>
                <p className="rounded-lg border border-[#241012]/[0.07] px-3 py-2">
                  <b className="text-[#241012]">Income connection:</b> the final rank score = Random Forest priority score + income need within this run (the lowest income ranks first). Declared-versus-OCR agreement is audit-only and adds no points. OCR reads both uploaded ITR pages, or a Barangay Certificate of Indigency when it is the accepted no-ITR proof; its labelled income threshold becomes the ranking income when readable. On an ITR, page 1 Item 8 taxpayer name must belong to the applicant - a family-name or given-name match verifies it, while a name mismatch or missing accepted proof ranks the applicant last because income cannot be verified.
                </p>
              </div>
            </section>
            );
          })()}
        </div>
      )}

      {/* Training-data result: persists after the progress modal closes, so the
          admin keeps proof of what Execute Training Data produced - the model
          file, its holdout metrics, the full log, and a download button. */}
      {lastRun?.mode === "train" && (
        <div className="overflow-hidden rounded-2xl border border-[#7B1113]/20 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#7B1113]/15 bg-gradient-to-r from-[#7B1113]/[0.06] to-white px-5 py-4">
            <div>
              <p className="text-sm font-bold text-[#241012]">
                Training data result
                <span className={`ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  lastRun.trainInfo?.persisted ? "bg-emerald-500/10 text-emerald-700" : "bg-red-100 text-red-700"
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${
                    lastRun.trainInfo?.persisted ? "bg-emerald-500" : "bg-red-500"
                  }`} />
                  {lastRun.trainInfo?.persisted ? "model saved" : "model not persisted"}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#6B5458]">
                Fitted on <b className="text-[#241012]">{histFile?.name || "the uploaded file"}</b>
                {lastRun.trainInfo ? ` \u00b7 ${lastRun.trainInfo.n_samples.toLocaleString()} rows \u00b7 ${lastRun.trainInfo.n_trees} trees` : ""}
                {" \u00b7 "}finished {lastRun.finishedAt}
                {" \u00b7 "}
                <span className="font-semibold text-[#7B1113]">
                  {lastRun.trainInfo?.persisted
                    ? "this model is used automatically by Execute AI Ranking"
                    : "save to Storage must succeed before later rankings can reuse this model"}
                </span>
              </p>
              {lastRun.trainInfo?.model_id && (
                <p className="mt-1 text-[10px] text-[#6B5458]">
                  Model ID: <code className="break-all font-semibold text-[#241012]">{lastRun.trainInfo.model_id}</code>
                  {" \u00b7 "}compare this ID with the AI Ranking analytics to confirm the same model was used.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="/api/ml/model"
                download="scholarship_rf_model.joblib"
                className="rounded-lg bg-[#7B1113] px-3.5 py-2 text-[11px] font-bold text-white hover:bg-[#540111]"
                title="Download the trained model (scholarship_rf_model.joblib)"
              >
                Download model
              </a>
              <button
                onClick={() => setShowTrainLog((v) => !v)}
                className="rounded-lg border border-[#7B1113]/30 px-3.5 py-2 text-[11px] font-bold text-[#7B1113] hover:bg-[#7B1113]/5"
              >
                {showTrainLog ? "Hide logs" : "View logs"}
              </button>
            </div>
          </div>

          <div className="border-b border-[#241012]/[0.07] bg-[#FAF7F5]/60 px-5 py-3 text-[11px] leading-5 text-[#6B5458]">
            <b className="text-[#241012]">How to read these results:</b>{" "}
            {lastRun.trainInfo?.evaluation?.available
              ? `Metrics compare predictions against ${lastRun.trainInfo.evaluation.n_test.toLocaleString()} held-out records with observed NPCINC labels. They indicate agreement with those labels, not a guarantee for every applicant.`
              : "This run has no observed NPCINC labels, so genuine held-out model-quality metrics are unavailable. Proxy targets are not presented as accuracy."}
          </div>
          {/* Genuine holdout metrics are shown only for observed NPCINC labels. */}
          {lastRun.trainInfo && (
            <div className="grid grid-cols-2 gap-px border-b border-[#241012]/[0.07] bg-[#241012]/[0.07] sm:grid-cols-4">
              {[
                {
                  label: "Overall accuracy",
                  value: lastRun.trainInfo.evaluation?.available ? fpct(lastRun.trainInfo.accuracy, 1) : "Not evaluated",
                  title: "Percentage of held-out rows with observed NPCINC labels classified correctly.",
                },
                {
                  label: "Priority detection (F1)",
                  value: lastRun.trainInfo.evaluation?.available ? fpct(lastRun.trainInfo.f1, 1) : "Not evaluated",
                  title: "Balance between finding priority applicants and avoiding incorrect priority labels.",
                },
                {
                  label: "Ranking separation (ROC-AUC)",
                  value: lastRun.trainInfo.evaluation?.available
                    ? lastRun.trainInfo.roc_auc != null ? fpct(lastRun.trainInfo.roc_auc, 1) : "Unavailable"
                    : "Not evaluated",
                  title: "How well the model separates priority from non-priority rows. 50% is random; 100% is perfect.",
                },
                { label: "Deployed model", value: "scholarship_rf_model.joblib", title: "This model is used by Execute AI Ranking." },
              ].map((m) => (
                <div key={m.label} className="bg-white px-5 py-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#6B5458]" title={m.title}>{m.label}</p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#241012]" title={m.value}>{m.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Second metrics row: the details an admin needs to audit the fit -
              precision/recall, the confusion matrix, the split, the exact
              hyperparameters, the label source and the 5 feature columns. */}
          {lastRun.trainInfo && (
            <div className="grid grid-cols-2 gap-px border-b border-[#241012]/[0.07] bg-[#241012]/[0.07] sm:grid-cols-4">
              {[
                {
                  label: "Precision / Recall",
                  value: lastRun.trainInfo.evaluation?.available
                    ? `${fpct(lastRun.trainInfo.precision, 1)} / ${fpct(lastRun.trainInfo.recall, 1)}`
                    : "Not evaluated",
                  title: "Of the rows the model called priority, how many were; and of the truly priority rows, how many it found.",
                },
                {
                  label: "Confusion matrix",
                  value: lastRun.trainInfo.confusion_matrix?.length
                    ? lastRun.trainInfo.confusion_matrix.map((row) => `[${row.join(", ")}]`).join(" ")
                    : "\u2014",
                  title: "[[true waitlist, false priority], [missed priority, true priority]] on the held-out split",
                },
                {
                  label: "Train / test split",
                  value: lastRun.trainInfo.evaluation?.available
                    ? `${lastRun.trainInfo.evaluation.n_train.toLocaleString()} / ${lastRun.trainInfo.evaluation.n_test.toLocaleString()}`
                    : "\u2014",
                  title: "Rows used to fit the forest / rows held back to measure it (80/20, seed 42).",
                },
                {
                  label: "Hyperparameters",
                  value: `${lastRun.trainInfo.n_trees} trees \u00b7 depth ${lastRun.trainInfo.model_params?.max_depth ?? "\u2014"} \u00b7 leaf ${lastRun.trainInfo.model_params?.min_samples_leaf ?? "\u2014"} \u00b7 seed ${lastRun.trainInfo.seed}`,
                  title: "Random Forest parameters - identical to the Colab notebook.",
                },
                {
                  label: "Rows fitted",
                  value: `${(lastRun.trainInfo.n_samples ?? 0).toLocaleString()} (file ${(lastRun.trainInfo.n_csv ?? 0).toLocaleString()}, real ${lastRun.trainInfo.n_real ?? 0}, synth ${lastRun.trainInfo.n_synthetic ?? 0})`,
                  title: "Execute Training Data fits the uploaded file only - no synthetic rows are blended in.",
                },
                {
                  label: "Label source",
                  value: lastRun.trainInfo.dataset?.label_sources
                    ? `${lastRun.trainInfo.dataset.label_sources.observed_npcinc.toLocaleString()} observed NPCINC / ${lastRun.trainInfo.dataset.label_sources.derived_proxy.toLocaleString()} proxy`
                    : lastRun.trainInfo.evaluation?.source || "\u2014",
                  title: "Observed PSA NPCINC deciles are the only labels presented as real accuracy.",
                },
                {
                  label: "Model artifact",
                  value: `${lastRun.trainInfo.persisted ? "saved to Storage" : "runtime only"} \u00b7 ${Math.round(lastRun.trainInfo.model_size_kb)} KB \u00b7 fit ${Math.round(lastRun.trainInfo.train_ms)} ms`,
                  title: lastRun.trainInfo.model_path,
                },
                {
                  label: "Feature columns",
                  value: (lastRun.trainInfo.feature_columns || []).join(", ") || "\u2014",
                  title: "The exact columns the forest was fitted on - matches the notebook's feature_cols list.",
                },
              ].map((m) => (
                <div key={m.label} className="bg-white px-5 py-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#6B5458]" title={m.title}>{m.label}</p>
                  <p className="mt-0.5 break-words text-[11px] font-bold text-[#241012]" title={m.value}>{m.value}</p>
                </div>
              ))}
            </div>
          )}

          {lastRun.trainInfo && Object.keys(lastRun.trainInfo.feature_importance || {}).length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#241012]/[0.07] px-5 py-2.5 text-[11px] text-[#6B5458]">
              <span
                className="text-[10px] font-extrabold uppercase tracking-wide text-[#7B1113]"
                title="The percentage shows how much each input contributed to the model's decisions."
              >
                Main factors used
              </span>
              {Object.entries(lastRun.trainInfo.feature_importance)
                .sort((a, b) => b[1] - a[1])
                .map(([name, value]) => (
                  <span key={name}>
                    {name.replace(/_/g, " ")} <b className="text-[#241012]">{(value * 100).toFixed(1)}%</b>
                  </span>
                ))}
            </div>
          )}

          {/* The full execution log, kept on screen as proof of the training run. */}
          {showTrainLog && (
            <div className="px-5 py-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">Execution log</p>
              <div className="mt-1.5 max-h-72 overflow-y-auto rounded-xl bg-[#241012] p-3 font-mono text-[10px] leading-relaxed text-[#F3E9EA]">
                {lastRun.logs.length === 0 && <p className="text-[#8B7376]">No log lines were captured.</p>}
                {lastRun.logs.map((line, i) => (
                  <p key={i} className={line.stderr ? "text-[#FF9A9A]" : undefined}>
                    {line.t != null ? <span className="text-[#8B7376]">[{line.t.toFixed(1)}s] </span> : null}
                    {line.msg}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {viewRanked.length === 0 ? (
        <EmptyState
          icon="&#129302;"
          title="No ranking generated yet"
          hint={
            histFile
              ? "With no program selected, click Execute Training Data to fit and evaluate the uploaded file. Select a program to train from that file, scan linked ITRs, and rank applicants in one run."
              : "Select a program, then click Execute AI Ranking — OCR scans only the ITRs linked to applicants in that program."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#241012]/[0.07] bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#241012]/[0.07] bg-gradient-to-r from-[#FAF7F5] to-white px-4 py-3">
            <div>
              <p className="text-sm font-bold text-[#241012]">
                AI Ranking Results
                {(() => {
                  // Proof of which model scored these applicants: the trained
                  // model from Execute Training Data, or a fresh local fit.
                  const ti = displayAnalyticsTrainInfo;
                  const usedTrained = Boolean(ti?.external) || String(ti?.model_source || "") === "external";
                  return usedTrained ? (
                    <span
                      className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700"
                      title={ti?.model_path || "Trained model from Execute Training Data"}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      trained model used
                    </span>
                  ) : null;
                })()}
              </p>
              <p className="mt-0.5 text-[11px] text-[#6B5458]">
                {(() => {
                  // Name of the program the chips are showing - not the Step 1
                  // dropdown, which only picks the next run's target.
                  const pname = resultPrograms.find((p) => p.id === effectiveDisplayId)?.name;
                  return pname ? `${pname} \u00b7 ` : "";
                })()}
                {viewRanked.length} applicant{viewRanked.length === 1 ? "" : "s"} ranked &middot;{" "}
                <span className="font-semibold text-[#7B1113]">Rank 1 = highest model-predicted priority</span>
                {" \u00b7 "}
                <span className="text-[#6B5458]">
                  {viewRanked.some((row) => row.savedResultOnly)
                    ? "saved ranking values restored from the database · run AI Ranking to refresh OCR details"
                    : "the OCR-read ITR amount is the ranking income when it can be read; the declared figure is kept as an audit column"}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={exportRankedCsv}
                className="rounded-lg bg-[#7B1113] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#540111]"
              >
                Export AI Ranking CSV
              </button>
            </div>
          </div>

          {/* Ranked-program chips: click one to show ONLY that scholarship
              program's results (table, summary stats and both CSV exports). */}
          {resultPrograms.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[#241012]/[0.07] bg-white px-4 py-2">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">
                Ranked programs
              </span>
              {resultPrograms.map((p) => {
                const active = p.id === effectiveDisplayId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDisplayProgramId(p.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? "bg-[#7B1113] text-white shadow-sm"
                        : "border border-[#7B1113]/30 text-[#7B1113] hover:bg-[#7B1113]/5"
                    }`}
                    title={`Show the ranking results of ${p.name} (${p.count} applicant(s))`}
                  >
                    {p.name}
                    <span
                      className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? "bg-white/20 text-white" : "bg-[#7B1113]/10 text-[#7B1113]"
                      }`}
                    >
                      {p.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!lastRun && savedRankings.length > 0 && (
            <div className="border-b border-[#241012]/[0.07] bg-amber-50 px-4 py-2 text-[11px] leading-5 text-amber-900">
              Showing <b>{savedRankings.length}</b> ranking result(s) restored from the database
              {savedRankings[0]?.generated_date
                ? ` \u00b7 last saved ${new Date(savedRankings[0].generated_date).toLocaleString("en-PH")}`
                : ""}
              . Rank, priority score, prediction, and applicant details persist. OCR comparisons, full execution logs,
              and training analytics are not stored in the current ranking table.
            </div>
          )}

          {/* The table is wider than the card: a clearly visible scrollbar plus a
              right-edge fade make it obvious there are more columns (Prediction,
              ITR) to the right. */}
          <div className="relative">
            <div className="max-h-[70vh] overflow-auto [scrollbar-color:#7B111359_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:rounded-full [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#7B1113]/45 [&::-webkit-scrollbar-track]:bg-[#241012]/[0.04]">
            <table className="w-full min-w-[1120px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#FAF7F5] text-[10px] uppercase tracking-wide text-[#6B5458] shadow-[0_1px_0_0_rgba(36,16,18,0.07)]">
                <tr>
                  <th className="px-3 py-2 font-bold">Rank</th>
                  <th className="px-3 py-2 font-bold">Student</th>
                  <th className="px-3 py-2 font-bold">Program</th>
                  <th className="px-3 py-2 font-bold">Year</th>
                  <th className="px-3 py-2 font-bold">Sex</th>
                  <th className="px-3 py-2 font-bold">Scholarship</th>
                  <th className="px-3 py-2 font-bold">Declared annual family income</th>
                  <th className="px-3 py-2 font-bold">Proof OCR income</th>
                  <th className="px-3 py-2 font-bold">OCR match</th>
                  <th className="px-3 py-2 font-bold">Financial need (%)</th>
                  <th className="px-3 py-2 font-bold">Priority</th>
                  <th className="px-3 py-2 font-bold" title="Random Forest priority + income need + proof/OCR match">Rank score</th>
                  <th className="px-3 py-2 font-bold">Prediction</th>
                  <th className="px-3 py-2 font-bold">Proof file</th>
                </tr>
              </thead>
              <tbody>
                {viewRanked.map((r, i) => (
                  <RankRow
                    key={r.application_id ?? `file-row-${i}`}
                    row={r}
                    index={i}
                    expanded={expanded === r.application_id && r.application_id != null}
                    onToggle={() => setExpanded(expanded === r.application_id ? null : r.application_id)}
                    onViewItr={viewItr}
                  />
                ))}
              </tbody>
            </table>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-white via-white/75 to-transparent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#241012]/[0.07] bg-[#FAF7F5] px-5 py-2.5 text-[10px] text-[#6B5458]">
            <span>
              Average priority{" "}
              <b className="text-[#7B1113]">
                {(viewRanked.reduce((s, r) => s + r.priority_score, 0) / viewRanked.length).toFixed(1)}%
              </b>
            </span>
            <span>
              High need{" "}
              <b className="text-[#7B1113]">{viewRanked.filter((r) => r.prediction === "High Need").length}</b>
            </span>
            <span>
              OCR income differs{" "}
              <b className="text-[#7B1113]">
                {viewRanked.some((row) => row.savedResultOnly) ? "\u2014" : viewRanked.filter((r) => r.ocr_income_differs).length}
              </b>
            </span>
            <span>
              Barangay OCR proof{" "}
              <b className="text-[#7B1113]">
                {viewRanked.filter((r) =>
                  barangayProof(r.proof_category, r.proof_type, r.document_type)
                ).length}
              </b>
            </span>
            <span>
              Name mismatch{" "}
              <b className="text-[#7B1113]">
                {viewRanked.some((row) => row.savedResultOnly)
                  ? "\u2014"
                  : viewRanked.filter((r) => r.itr_name_status === "mismatch").length}
              </b>
            </span>
            <span className="ml-auto">
              {viewRanked.some((row) => row.savedResultOnly)
                ? "Saved OCR breakdown and rank-score details are not available after refresh."
                : "Click any row to see the OCR breakdown and rank-score inputs."}
            </span>
          </div>
        </div>
      )}

      {busy && progressVisible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-[#241012]/[0.07] bg-gradient-to-r from-[#FAF7F5] to-white px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-[#7B1113]/20 border-t-[#7B1113]" />
                <div>
                  <p className="text-sm font-bold text-[#241012]">
                    {busy === "train"
                      ? "Training the model on your uploaded file"
                      : busy === "scan"
                        ? "AI OCR is running"
                        : "AI OCR + Random Forest ranking is running"}
                  </p>
                  <p className="text-[11px] text-[#8B7376]">
                    {busy === "train" ? "Fitting the Random Forest (no OCR, no ranking)" : phaseLabel[phase]} &middot; {elapsed}s elapsed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProgressVisible(false)}
                  aria-label="Hide progress window without stopping the run"
                  title="Hide this window; OCR and ranking will continue"
                  className="ml-auto rounded-lg border border-[#241012]/15 px-3 py-1.5 text-[10px] font-bold text-[#6B5458] hover:bg-[#FAF7F5]"
                >
                  Hide
                </button>
              </div>

              <div className="mt-4 flex items-center">
                {(busy === "train"
                  ? (["preparing", "training", "deploying"] as string[])
                  : (["scanning", "training", "ranking", "saving"] as string[])
                ).map((step, i, arr) => {
                  const stepIndex =
                    busy === "train"
                      ? phase === "scanning"
                        ? 0
                        : phase === "training"
                          ? 1
                          : 2
                      : arr.indexOf(phase);
                  const done = i < stepIndex;
                  const active = i === stepIndex;
                  return (
                    <div key={step} className="flex flex-1 items-center last:flex-none">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ring-1 ${
                            done
                              ? "bg-[#7B1113] text-white ring-[#7B1113]"
                              : active
                                ? "bg-white text-[#7B1113] ring-[#7B1113] animate-pulse"
                                : "bg-white text-[#8B7376] ring-[#241012]/15"
                          }`}
                        >
                          {done ? "\u2713" : i + 1}
                        </span>
                        <span
                          className={`hidden text-[10px] font-semibold uppercase tracking-wide sm:inline ${
                            active ? "text-[#7B1113]" : done ? "text-[#241012]" : "text-[#8B7376]"
                          }`}
                        >
                          {step}
                        </span>
                      </div>
                      {i < arr.length - 1 && (
                        <span className={`mx-2 h-px flex-1 ${done ? "bg-[#7B1113]" : "bg-[#241012]/12"}`} />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#7B1113]/10">
                <div
                  className="h-2 rounded-full bg-gradient-to-r from-[#7B1113] to-[#B01E28] transition-all"
                  style={{
                    width: progress.total ? `${Math.round((progress.done / progress.total) * 100)}%` : phase === "scanning" ? "35%" : "90%",
                  }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-[#6B5458]">
                {progress.total ? `${progress.done}/${progress.total} documents processed` : "Starting the pipeline..."}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {runDocs.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">Documents</p>
                  {runDocs.map((d) => (
                    <div key={d.path} className="rounded-xl border border-[#241012]/[0.06] bg-white px-3 py-2.5 transition hover:border-[#7B1113]/25">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] ring-1 ${
                              d.status === "done" && !d.error
                                ? "bg-emerald-50 text-emerald-600 ring-emerald-200"
                                : d.status === "error" || d.error
                                  ? "bg-red-50 text-red-600 ring-red-200"
                                  : d.status === "scanning"
                                    ? "bg-[#7B1113]/10 text-[#7B1113] ring-[#7B1113]/25 animate-pulse"
                                    : "bg-gray-50 text-gray-500 ring-gray-200"
                            }`}
                          >
                            {d.status === "done" && !d.error ? "\u2713" : d.status === "error" || d.error ? "!" : "\u2022"}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold text-[#241012]">
                              <span className="mr-1 text-[10px] text-[#8B7376]">[{d.index}/{d.total}]</span>
                              {d.path}
                              {d.path2 ? ` + ${d.path2}` : ""}
                            </p>
                            <p className="text-[10px] text-[#8B7376]">
                              {d.student_name || "not linked to an application"}
                              {d.declared_income != null && ` \u00b7 declared ${peso(d.declared_income)}`}
                            </p>
                          </div>
                        </div>
                        <DocBadge doc={d} />
                      </div>
                      {d.ocr_value != null ? (
                        <div className="mt-1.5 space-y-0.5 rounded-lg bg-[#FAF7F5] px-2.5 py-1.5 text-[10px] text-[#6B5458]">
                          <p>
                            OCR read <b className="text-[#7B1113]">{peso(d.ocr_value)}</b>
                            {d.confidence ? ` \u00b7 confidence ${d.confidence.toFixed(3)}` : ""}
                            {d.cached ? " \u00b7 served from cache" : ""}
                          </p>
                          <p>
                            Income alignment vs declared amount:{" "}
                            <b className="text-[#7B1113]">{pct(d.accuracy_pct ?? d.match?.align_pct, 2)}</b>
                            {d.declared_income != null &&
                              ` \u00b7 typed ${peso(d.declared_income)} vs OCR ${peso(d.ocr_value)}`}
                            {d.income_delta != null &&
                              Math.abs(d.income_delta) > 0.5 &&
                              ` \u00b7 corrected ${d.income_delta > 0 ? "+" : ""}${peso(d.income_delta)}`}
                          </p>
                          <p>
                            Financial need score:{" "}
                            <b className="text-[#7B1113]">
                              {d.need_score != null ? `${d.need_score.toFixed(1)}%` : "\u2014"}
                            </b>
                            {d.income_source === "ocr_itr" || d.income_source === "ocr_barangay_indigency"
                              ? ` \u00b7 from the OCR-read ${incomeSourceLabel(d.income_source).toLowerCase()} amount`
                              : d.need_score != null
                                ? " \u00b7 from the declared income (no usable proof reading)"
                                : ""}
                          </p>
                          {d.ocr_name && (
                            <p>
                              {proofNameLabel(d.proof_category, d.proof_type, d.document_type)}:{" "}
                              <b className="text-[#7B1113]">{d.ocr_name}</b>
                              {d.name_match?.status === "verified"
                                ? ` \u00b7 matches the applicant ${
                                    d.name_match.matched_part === "last_name"
                                      ? "(family name)"
                                      : d.name_match.matched_part === "first_name"
                                        ? "(given name)"
                                        : "(family + given name)"
                                  } \u2713`
                                : d.name_match?.status === "mismatch"
                                  ? " \u00b7 does NOT belong to the applicant \u2717 - ranked last like unverifiable proof"
                                  : ""}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[10px] text-[#6B5458]">
                          {d.declared_income != null && `declared ranking income ${peso(d.declared_income)}`}
                          {d.ocr_name && ` \u00b7 ${proofNameLabel(d.proof_category, d.proof_type, d.document_type)}: "${d.ocr_name}"`}
                          {d.skipped ? ` \u00b7 ${d.skipped}` : ""}
                          {!d.skipped && !d.error && d.status === "done" && " \u00b7 OCR finished but did not find a supported income amount (declared income used)"}
                          {!d.skipped && !d.error && d.status === "scanning" && " \u00b7 scanning..."}
                          {!d.skipped && !d.error && d.status === "queued" && " \u00b7 waiting for OCR scan"}
                        </p>
                      )}
                      {(d.method || d.attempts || d.preview?.length) && (
                        <div className="mt-2 border-t border-[#241012]/[0.06] pt-2 text-[10px] text-[#6B5458]">
                          <div className="mb-2 rounded-lg border border-[#241012]/[0.06] bg-white p-2">
                            <p className="mb-1 font-bold text-[#241012]">
                              Labeled {proofOcrLabel(d.proof_category, d.proof_type, d.document_type)} candidates
                            </p>
                            {!!d.itr_fields?.length ? (
                              <>
                                <div className="space-y-1">
                                  {d.itr_fields.map((field) => (
                                    <p key={`${field.page}-${field.field}`} className="flex flex-wrap justify-between gap-x-3">
                                      <span>
                                        Page {field.page} · {field.label}
                                        {field.kind === "tax" ? " · tax (not income)" : ""}
                                      </span>
                                      <b className={field.kind === "income" ? "text-emerald-700" : "text-[#6B5458]"}>
                                        {typeof field.value === "number" ? peso(field.value) : field.value}
                                        {` · ${pct(field.confidence * 100, 1)} confidence`}
                                      </b>
                                    </p>
                                  ))}
                                </div>
                                <p className="mt-1 text-[9px] text-[#8B7376]">
                                  OCR candidates need manual verification. Tax/payment amounts are never income; only a labelled proof income figure (ITR or Barangay threshold) is used for ranking. Declared income is the audit fallback.
                                </p>
                              </>
                            ) : (d.anchor || d.amount_line || d.ocr_value != null) ? (
                              <>
                                <p className="font-bold text-[#241012]">Labeled {proofOcrLabel(d.proof_category, d.proof_type, d.document_type)} candidates (OCR)</p>
                                <div className="mt-1 space-y-1">
                                  <p className="flex flex-wrap items-start justify-between gap-2 rounded-md bg-emerald-50 px-2 py-1 text-[10px] text-[#241012]">
                                    <span className="min-w-0 flex-1">
                                      <span className="font-semibold">{d.anchor || "Extracted income"}</span>
                                      {d.method ? <span className="text-[#6B5458]">{` · ${d.method}`}</span> : null}
                                    </span>
                                    <b className="text-emerald-700">
                                      {d.ocr_value != null ? peso(d.ocr_value) : (d.amount_line || "—")}
                                      {d.confidence != null ? ` · ${pct(d.confidence * 100, 1)} confidence` : ""}
                                    </b>
                                  </p>
                                </div>
                              </>
                            ) : (
                              <p className="rounded-md bg-[#F7F2F0] px-2 py-1.5 text-[#7B1113]">
                                No labeled {proofOcrLabel(d.proof_category, d.proof_type, d.document_type)} candidates detected for this document.
                              </p>
                            )}
                          </div>
                          <p>
                            OCR diagnostics: {d.attempts ?? 0} pass(es), {d.line_count ?? 0} detected line(s),{" "}
                            {d.ocr_ms ?? 0} ms total
                            {d.income_page ? ` · income selected from Page ${d.income_page}` : ""}
                            {d.variant ? ` · ${d.variant}` : ""}
                            {d.box_thresh != null ? ` · box threshold ${d.box_thresh.toFixed(2)}` : ""}
                          </p>
                          {d.method && <p>Extraction rule: {d.method}</p>}
                          {d.anchor && <p>Income label: {d.anchor}</p>}
                          {d.amount_line && <p>Matched OCR line: {d.amount_line}</p>}
                          {d.steps?.length ? <p>Preprocessing: {d.steps.join(" → ")}</p> : null}
                          {d.preview?.length ? (
                            <details className="mt-1">
                              <summary className="cursor-pointer font-semibold text-[#7B1113]">
                                OCR text preview ({d.preview.length} lines)
                              </summary>
                              <div className="mt-1 max-h-36 overflow-y-auto rounded bg-[#FAF7F5] p-2 font-mono">
                                {d.preview.map((line, index) => (
                                  <p key={index}>
                                    {line.score.toFixed(3)} · {line.text}
                                  </p>
                                ))}
                              </div>
                            </details>
                          ) : null}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-4 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">Execution log</p>
              <div
                ref={logRef}
                className="mt-1.5 h-56 overflow-y-auto rounded-xl bg-[#241012] p-3 font-mono text-[10px] leading-relaxed text-[#F3E9EA]"
              >
                {logLines.length === 0 && <p className="text-[#8B7376]">Waiting for the pipeline...</p>}
                {logLines.map((line, i) => (
                  <p key={i} className={line.stderr ? "text-[#FF9A9A]" : undefined}>
                    {line.t != null ? <span className="text-[#8B7376]">[{line.t.toFixed(1)}s] </span> : null}
                    {line.msg}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {busy && !progressVisible && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-xl border border-[#7B1113]/20 bg-white px-4 py-3 shadow-xl">
          <span className="h-3 w-3 animate-pulse rounded-full bg-[#7B1113]" />
          <div>
            <p className="text-[11px] font-bold text-[#241012]">Run continues in background</p>
            <p className="text-[10px] text-[#6B5458]">
              {phaseLabel[phase]}{progress.total ? ` · ${progress.done}/${progress.total} documents` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProgressVisible(true)}
            className="rounded-lg bg-[#7B1113] px-3 py-1.5 text-[10px] font-bold text-white hover:bg-[#540111]"
          >
            Show details
          </button>
        </div>
      )}
    </div>
  );
}

function DocBadge({ doc }: { doc: DocUi }) {
  if (doc.status === "queued") {
    return <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">Queued</span>;
  }
  if (doc.status === "scanning") {
    return <span className="shrink-0 rounded-full bg-[#7B1113]/10 px-2 py-0.5 text-[10px] font-bold text-[#7B1113]">Scanning...</span>;
  }
  if (doc.status === "skipped" || doc.skipped) {
    return <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">Skipped</span>;
  }
  if (doc.status === "error" || doc.error) {
    return <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">No value</span>;
  }
  if (doc.match?.exact_match) {
    return <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">Exact match</span>;
  }
  if (doc.match?.status === "mismatch") {
    return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Mismatch {pct(doc.match.align_pct, 1)}</span>;
  }
  if (doc.ocr_value == null) {
    return <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">No OCR value (declared used)</span>;
  }
  return <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">Done</span>;
}

function RankBadge({ index }: { index: number }) {
  const styles = [
    "bg-gradient-to-br from-[#FDE68A] to-[#D97706] text-[#5B3406] ring-1 ring-[#D97706]/40",
    "bg-gradient-to-br from-[#E5E7EB] to-[#9CA3AF] text-[#374151] ring-1 ring-gray-400/40",
    "bg-gradient-to-br from-[#FED7AA] to-[#C2703B] text-[#5B2E12] ring-1 ring-[#C2703B]/40",
  ];
  if (index < 3) {
    return (
      <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-extrabold shadow-sm ${styles[index]}`}>
        {index + 1}
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#7B1113]/10 text-[11px] font-extrabold text-[#7B1113] ring-1 ring-[#7B1113]/20">
      {index + 1}
    </span>
  );
}

function ScoreMeter({ value, tone }: { value: number; tone: "priority" | "need" }) {
  const clamped = Math.max(0, Math.min(100, value));
  const fill =
    tone === "priority"
      ? "bg-gradient-to-r from-[#7B1113] to-[#B01E28]"
      : clamped >= 70
        ? "bg-gradient-to-r from-[#DC2626] to-[#F87171]"
        : clamped >= 40
          ? "bg-gradient-to-r from-[#D97706] to-[#FBBF24]"
          : "bg-gradient-to-r from-[#059669] to-[#34D399]";
  return (
    <div className="min-w-[86px]">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-bold ${tone === "priority" ? "text-[#7B1113]" : "text-[#241012]"}`}>
          {value.toFixed(1)}%
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#241012]/[0.08]">
        <div className={`h-1.5 rounded-full transition-all ${fill}`} style={{ width: `${Math.max(3, clamped)}%` }} />
      </div>
    </div>
  );
}

function RankRow({
  row,
  index,
  expanded,
  onToggle,
  onViewItr,
}: {
  row: RankedRow;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  onViewItr: (path: string, bucket: "itr-documents" | "barangay-documents" | "support-documents") => void;
}) {
  const predictionChip =
    row.prediction === "High Need"
      ? "bg-[#FEE2E2] text-[#B91C1C] ring-1 ring-[#DC2626]/30"
      : row.prediction === "Moderate Need"
        ? "bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#D97706]/30"
        : "bg-[#D1FAE5] text-[#065F46] ring-1 ring-[#059669]/30";
  const isBarangay = barangayProof(row.proof_category, row.proof_type, row.document_type);
  const barangayBucket: "barangay-documents" | "support-documents" =
    row.barangay_bucket || "barangay-documents";
  const proofLabel = proofOcrLabel(row.proof_category, row.proof_type, row.document_type);
  const nameLabel = proofNameLabel(row.proof_category, row.proof_type, row.document_type);
  const trust: "verified" | "mismatch" | "unverified" | "no_itr" | "manual_alternative" | "not_saved" =
    row.savedResultOnly ? "not_saved" : row.itr_trust ?? (row.itr_path || row.itr_path_p2 ? "mismatch" : "no_itr");
  const matchChip =
    trust === "not_saved"
      ? { cls: "bg-gray-100 text-gray-600 ring-gray-300/50", dot: "bg-gray-400", text: "Details not saved", title: "The ranking row persisted, but OCR details are not part of the current ranking_result table" }
      : trust === "verified"
      ? { cls: "bg-[#D1FAE5] text-[#065F46] ring-[#059669]/30", dot: "bg-emerald-500", text: `${pct(row.ocr_match_pct, 1)} \u2713`, title: `${proofLabel} income matches the declared income - this agreement is audit-only, not added to the rank score` }
      : trust === "manual_alternative"
        ? { cls: "bg-[#FEF3C7] text-[#92400E] ring-[#D97706]/30", dot: "bg-amber-500", text: "Recognized, no income", title: "The certificate was recognized but no income threshold was read - declared income is used; admin/CHED must verify manually" }
      : trust === "mismatch"
        ? { cls: "bg-[#FEF3C7] text-[#92400E] ring-[#D97706]/30", dot: "bg-amber-500", text: `${pct(row.ocr_match_pct, 1)} \u2717`, title: `OCR income differs from the declared income - this is an audit flag only; it does not add or remove rank points` }
        : trust === "unverified"
          ? { cls: "bg-gray-100 text-gray-600 ring-gray-300/50", dot: "bg-gray-400", text: "OCR unavailable", title: "A proof file was uploaded, but OCR could not read an income amount; declared income is used and no agreement is recorded." }
          : { cls: "bg-gray-100 text-gray-600 ring-gray-300/50", dot: "bg-gray-400", text: "No proof", title: "No accepted proof uploaded - the declared income cannot be verified, so this applicant is ranked last" };
  const trustNote =
    trust === "not_saved"
      ? "OCR comparison was not stored with this ranking result"
      : trust === "verified"
      ? `Declared income matches the ${proofLabel} figure (${pct(row.ocr_match_pct, 1)}) - audit only; no rank points are added`
      : trust === "manual_alternative"
        ? "Certificate recognized, but no income figure was read - declared income used; manual verification required"
      : trust === "mismatch"
        ? `OCR income differs from declared income (${pct(row.ocr_match_pct, 1)}) - audit flag only; the rank score is unchanged`
        : trust === "unverified"
          ? "Proof uploaded, but OCR did not find an income - declared income used; no agreement recorded"
          : "No accepted proof - declared income is unverified, so ranked last";
  // Proof name verification: verified / mismatch / not read. A mismatch
  // demotes the applicant to the unverifiable tier (ranked last).
  const nameChip =
    row.itr_name_status === "verified"
      ? {
          cls: "bg-[#D1FAE5] text-[#065F46] ring-[#059669]/30",
          dot: "bg-emerald-500",
          text: "Name \u2713",
          title: `${nameLabel} reads "${row.itr_name ?? ""}" - matches the applicant's ${
            row.itr_name_matched_part === "last_name"
              ? "family name"
              : row.itr_name_matched_part === "first_name"
                ? "given name"
                : "family and given name"
          } (verified)`,
        }
      : row.itr_name_status === "mismatch"
        ? {
            cls: "bg-[#FEE2E2] text-[#B91C1C] ring-[#DC2626]/30",
            dot: "bg-red-500",
            text: "Name \u2717 mismatch",
            title: `${nameLabel} reads "${row.itr_name ?? "unreadable"}" - not the applicant's name, so this proof cannot verify income and the applicant is ranked last`,
          }
        : row.savedResultOnly
          ? row.itr_path || row.itr_path_p2
            ? {
                cls: "bg-gray-100 text-gray-600 ring-gray-300/50",
                dot: "bg-gray-400",
                text: "Name not saved",
                title: "This result was saved before proof name verification existed",
              }
            : null
          : row.itr_path || row.itr_path_p2
            ? {
                cls: "bg-gray-100 text-gray-600 ring-gray-300/50",
                dot: "bg-gray-400",
                text: "Name not read",
                title: `A proof file was uploaded, but ${nameLabel.toLowerCase()} could not be read`,
              }
            : null;
  return (
    <>
      <tr
        className={`cursor-pointer border-t border-[#241012]/[0.05] transition-colors hover:bg-[#7B1113]/[0.04] ${
          index % 2 ? "bg-[#FAF9F8]" : "bg-white"
        } ${index === 0 ? "shadow-[inset_3px_0_0_0_#7B1113]" : ""}`}
        onClick={onToggle}
      >
        <td className="px-4 py-3">
          <RankBadge index={index} />
        </td>
        <td className="px-4 py-3">
          <div className="whitespace-nowrap font-semibold text-[#241012]">
            {row.student_name || `File row ${index + 1}`}
          </div>
          <div className="whitespace-nowrap text-[10px] text-[#8B7376]">
            {row.student_number || (row.application_id != null ? "\u2014" : "from uploaded training file")}
          </div>
        </td>
        <td className="px-3 py-2">
          <div className="max-w-[160px] truncate text-[#6B5458]" title={row.program || undefined}>
            {row.program || "\u2014"}
          </div>
        </td>
        <td className="px-3 py-2 text-[#6B5458]">{row.year_level || "\u2014"}</td>
        <td className="px-3 py-2 text-[#6B5458]">{row.sex || "\u2014"}</td>
        <td className="px-3 py-2 text-[#6B5458]">{row.scholarship}</td>
        <td className="whitespace-nowrap px-3 py-2">
          <div className="font-semibold text-[#7B1113]">{peso(row.declared_income ?? row.annual_income_family)}</div>
          <div className="text-[10px] text-[#8B7376]">
            {row.savedResultOnly
              ? "details not saved"
              : row.declared_income == null
                ? "not declared"
                : row.income_source === "ocr_itr" || row.income_source === "ocr_barangay_indigency"
                  ? `audit figure \u00b7 ${incomeSourceLabel(row.income_source)} ranks`
                  : "ranking income"}
          </div>
        </td>
        <td className="whitespace-nowrap px-3 py-2" title={row.ocr_error || undefined}>
          <div className={`font-semibold ${row.ocr_income == null ? "text-[#8B7376]" : "text-[#241012]"}`}>
            {peso(row.ocr_income)}
          </div>
          <div className="max-w-[170px] truncate text-[10px] text-[#8B7376]">
            {row.savedResultOnly
              ? "OCR details not saved"
              : row.ocr_income != null
                ? row.income_source === "ocr_itr" && row.itr_path && !row.itr_path_p2
                  ? "ranking income (ITR page 1)"
                  : row.income_source === "ocr_itr" || row.income_source === "ocr_barangay_indigency"
                    ? `ranking income (${incomeSourceLabel(row.income_source)})`
                    : "amount read from proof"
                : row.ocr_scan_failed && row.ocr_error
                  ? `scan failed: ${row.ocr_error}`
                  : row.itr_path || row.itr_path_p2
                    ? "income not detected"
                    : "no proof uploaded"}
          </div>
        </td>
        <td className="px-3 py-2">
          <div className="flex flex-col items-start gap-1">
            <span
              title={matchChip.title}
              className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${matchChip.cls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${matchChip.dot}`} />
              {matchChip.text}
            </span>
            {nameChip && (
              <span
                title={nameChip.title}
                className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${nameChip.cls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${nameChip.dot}`} />
                {nameChip.text}
              </span>
            )}
          </div>
        </td>
        <td className="px-3 py-2">
          {row.financial_need_score == null
            ? <span className="text-[#8B7376]">{"\u2014"}</span>
            : <ScoreMeter value={row.financial_need_score} tone="need" />}
        </td>
        <td className="px-3 py-2">
          <ScoreMeter value={row.priority_score} tone="priority" />
        </td>
        <td className="px-3 py-2" title="RF priority + income need (proof/OCR match is audit-only)">
          {row.rank_score == null ? (
            <span className="text-[#8B7376]">{"\u2014"}</span>
          ) : (
            <div className="whitespace-nowrap">
              <span className="font-extrabold text-[#7B1113]">{row.rank_score.toFixed(1)}</span>
              <span className="ml-1 text-[9px] text-[#8B7376]">
                = {row.priority_score.toFixed(0)}+{row.income_need_pct?.toFixed(0) ?? "0"}
              </span>
            </div>
          )}
        </td>
        <td className="px-3 py-2">
          <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${predictionChip}`}>
            {row.prediction}
          </span>
        </td>
        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-col items-start gap-1">
            {row.itr_path && (
              <button
                onClick={() => onViewItr(row.itr_path!, isBarangay ? barangayBucket : "itr-documents")}
                title={`${isBarangay ? barangayBucket : "itr-documents"}/${row.itr_path}`}
                className="inline-flex whitespace-nowrap items-center gap-1 rounded-lg border border-[#7B1113]/25 px-2.5 py-1.5 text-[10px] font-bold text-[#7B1113] transition hover:bg-[#7B1113]/10"
              >
                {isBarangay ? "View Barangay" : "View ITR 1"}
              </button>
            )}
            {row.itr_path_p2 && !isBarangay && (
              <button
                onClick={() => onViewItr(row.itr_path_p2!, "itr-documents")}
                title={`itr-documents/${row.itr_path_p2}`}
                className="inline-flex whitespace-nowrap items-center gap-1 rounded-lg border border-[#7B1113]/25 px-2.5 py-1.5 text-[10px] font-bold text-[#7B1113] transition hover:bg-[#7B1113]/10"
              >
                View ITR 2
              </button>
            )}
            {row.barangay_path && !isBarangay && (
              <button
                onClick={() => onViewItr(row.barangay_path!, barangayBucket)}
                title={`${barangayBucket}/${row.barangay_path}`}
                className="inline-flex whitespace-nowrap items-center gap-1 rounded-lg border border-emerald-600/25 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-50"
              >
                View Barangay
              </button>
            )}
            {!row.itr_path && !row.itr_path_p2 && !row.barangay_path && <span className="text-[#8B7376]">None</span>}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="border-t border-[#241012]/[0.05] bg-[#FAF7F5]">
          <td colSpan={14} className="px-3 py-3">
            <div className="grid gap-3 text-[11px] md:grid-cols-3">
              <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-3.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">OCR result</p>
                <p className="flex justify-between gap-2 py-0.5">
                  Proof type <b>{isBarangay ? "Barangay Certificate of Indigency" : row.proof_type || "ITR"}</b>
                </p>
                {(row.itr_path || row.itr_path_p2) && (
                  <p className="flex justify-between gap-2 py-0.5">
                    <span>Storage bucket</span>
                    <b className="break-all text-right">{isBarangay ? barangayBucket : "itr-documents"}</b>
                  </p>
                )}
                {row.itr_path && (
                  <p className="flex justify-between gap-2 py-0.5">
                    <span>Storage path</span>
                    <b className="break-all text-right text-[10px]">{row.itr_path}</b>
                  </p>
                )}
                {row.itr_path_p2 && !isBarangay && (
                  <p className="flex justify-between gap-2 py-0.5">
                    <span>Storage path (page 2)</span>
                    <b className="break-all text-right text-[10px]">{row.itr_path_p2}</b>
                  </p>
                )}
                <p className="flex justify-between gap-2 py-0.5">
                  Income source <b>{incomeSourceLabel(row.income_source)}</b>
                </p>
                <p className="flex justify-between gap-2 py-0.5">Declared income <b>{peso(row.declared_income)}</b></p>
                <p className="flex justify-between gap-2 py-0.5">OCR income <b>{peso(row.ocr_income)}</b></p>
                <p className="flex justify-between gap-2 py-0.5">
                  <span>Income used for ranking</span>
                  <b className="text-[#7B1113]">{peso(row.income_used ?? row.declared_income)}</b>
                </p>
                {row.ocr_income_differs && row.income_delta != null && (
                  <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700">
                    OCR differs by {row.income_delta > 0 ? "+" : ""}{peso(row.income_delta)} &mdash;{" "}
                    {row.income_source === "ocr_itr" || row.income_source === "ocr_barangay_indigency"
                      ? `the OCR-read ${isBarangay ? "Barangay income threshold" : "ITR"} is the ranking income, so this mismatch is what the need score is based on - review it.`
                      : "declared income remains the ranking income; review this proof mismatch."}
                  </p>
                )}
                <p className="flex justify-between gap-2 py-0.5">
                  <span>{isBarangay ? "Name on certificate" : "ITR name (Item 8)"}</span>
                  <b
                    className={
                      row.itr_name_status === "verified"
                        ? "text-emerald-700"
                        : row.itr_name_status === "mismatch"
                          ? "text-red-700"
                          : "text-gray-500"
                    }
                  >
                    {row.itr_name_status === "verified"
                      ? `"${row.itr_name ?? ""}" matches the applicant${
                          row.itr_name_matched_part
                            ? ` (${row.itr_name_matched_part === "both" ? "family + given" : row.itr_name_matched_part === "last_name" ? "family name" : "given name"})`
                            : ""
                        }`
                      : row.itr_name_status === "mismatch"
                        ? `"${row.itr_name ?? "unreadable"}" is not the applicant - ranked last like unverifiable proof`
                        : row.itr_path || row.itr_path_p2
                          ? `Name could not be read from ${isBarangay ? "the certificate" : "page 1"}`
                          : "No proof"}
                  </b>
                </p>
                {!isBarangay && row.itr_path && !row.itr_path_p2 && row.ocr_income != null && (
                  <p className="rounded-lg bg-amber-50 px-2 py-1 text-amber-700">
                    Page 2 not uploaded - the ranking income was read from ITR page 1 (tax rows Item 23/25/29), not the annual income table. Ask for page 2 to rank on the verified annual income figure.
                  </p>
                )}
                <p className="flex justify-between gap-2 py-0.5">
                  <span>{proofLabel} check</span>
                  <b className={trust === "verified" ? "text-emerald-700" : trust === "mismatch" ? "text-amber-700" : "text-gray-500"}>
                    {trustNote}
                  </b>
                </p>
              </div>
              <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-3.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">Rank score breakdown</p>
                <p className="flex justify-between gap-2 py-0.5">
                  <span>Ranking basis</span>
                  <b className="text-[#7B1113]">RF priority + income need</b>
                </p>
                <p className="flex justify-between gap-2 py-0.5">Financial need score <b>{row.financial_need_score != null ? `${row.financial_need_score.toFixed(1)}%` : "\u2014"}</b></p>
                <p className="flex justify-between gap-2 py-0.5">{proofLabel} match score (audit only) <b>{row.ocr_match_score != null ? row.ocr_match_score.toFixed(2) : row.ocr_status === "not_comparable" ? "\u2014" : row.ocr_match_pct?.toFixed(2) ?? "\u2014"}</b></p>
                <p className="flex justify-between gap-2 py-0.5">Income need (100 = lowest) <b>{row.income_need_pct != null ? row.income_need_pct.toFixed(2) : "\u2014"}</b></p>
                <p className="flex justify-between gap-2 py-0.5">Priority score (RF) <b className="text-[#7B1113]">{row.priority_score.toFixed(2)}</b></p>
                <p className="mt-1 flex justify-between gap-2 rounded-lg bg-[#7B1113]/[0.06] px-2 py-1">
                  <span className="font-bold text-[#241012]">Total rank score</span>
                  <b className="text-[#7B1113]">{row.rank_score != null ? row.rank_score.toFixed(2) : "\u2014"}</b>
                </p>
                {row.probability != null && (
                  <p className="flex justify-between gap-2 py-0.5">P(high need) <b>{(row.probability * 100).toFixed(1)}%</b></p>
                )}
                {!row.itr_path && !row.itr_path_p2 && (
                  <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">
                    No accepted proof uploaded &mdash; income could not be verified, so this applicant is ranked last.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-[#241012]/[0.06] bg-white p-3.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6B5458]">Applicant</p>
                <p className="flex justify-between gap-2 py-0.5">Program <b>{row.program || "\u2014"}</b></p>
                <p className="flex justify-between gap-2 py-0.5">Year level <b>{row.year_level || "\u2014"}</b></p>
                <p className="flex justify-between gap-2 py-0.5">Sex <b>{row.sex || "\u2014"}</b></p>
                <p className="mt-1 break-all rounded-lg bg-[#FAF7F5] px-2 py-1 text-[10px] text-[#6B5458]">
                  {row.itr_path ? `ITR 1: ${row.itr_path}` : ""}
                  {row.itr_path && row.itr_path_p2 ? "\n" : ""}
                  {row.itr_path_p2 ? `ITR 2: ${row.itr_path_p2}` : ""}
                  {!row.itr_path && !row.itr_path_p2 ? "No ITR uploaded yet" : ""}
                </p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
