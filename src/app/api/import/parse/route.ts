import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const runtime = "nodejs";
// The ML service on Render may be asleep (free tier) when this route is hit:
// waking it costs ~50 s, so this budget has to cover the cold start plus the
// actual sheet parse instead of timing out mid-import.
export const maxDuration = 300;

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = [".csv", ".xlsx", ".xlsm", ".xltx"];

/** Uploaded sheets are saved as rows of the imported_sheets table - one row
 *  per file, one folder-free scope per page - so nothing lives in a storage
 *  bucket and every import survives a refresh. */
const SCOPES = new Set(["applications", "approvals"]);

interface SheetRowRecord {
  import_id: string;
  scope: string;
  file_name: string;
  file_size: number | null;
  sheet_name: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

let cachedPython: string | null = null;

function resolvePython(): string {
  if (cachedPython) return cachedPython;
  const candidates: Array<{ bin: string; args: string[] }> = [];
  if (process.env.PYTHON_BIN) {
    candidates.push({ bin: process.env.PYTHON_BIN, args: ["-c", "import sys; print(sys.version)"] });
  }
  candidates.push({ bin: "python", args: ["-c", "import sys; print(sys.version)"] });
  candidates.push({ bin: "py", args: ["-3", "-c", "import sys; print(sys.version)"] });
  for (const candidate of candidates) {
    try {
      const probe = spawnSync(candidate.bin, candidate.args, {
        windowsHide: true,
        timeout: 15000,
        stdio: ["ignore", "pipe", "ignore"],
      });
      if (probe.status === 0 && probe.stdout && probe.stdout.toString().trim().startsWith("3")) {
        cachedPython = candidate.bin;
        return cachedPython;
      }
    } catch {
      // try the next candidate
    }
  }
  throw new Error("Python 3 was not found. Install Python 3 (or set PYTHON_BIN) so backend/ml/read_sheet.py can run.");
}

/** backend/ml/read_sheet.py lives at <repo>/backend/ml/read_sheet.py. The dev
 *  server's cwd is the Next root, but the route used to walk one level up,
 *  which broke after the project folder was renamed - so probe both roots
 *  instead of assuming a layout. */
function resolveReader(): { reader: string; cwd: string } | null {
  const roots = [path.resolve(process.cwd()), path.resolve(process.cwd(), "..")];
  for (const root of roots) {
    const reader = path.join(root, "backend", "ml", "read_sheet.py");
    if (existsSync(reader)) return { reader, cwd: root };
  }
  return null;
}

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
        const parsed = JSON.parse(decodeURIComponent(rest.join("=")));
        if (parsed?.access_token) return parsed.access_token;
      } catch {
        return rest.join("=");
      }
    }
  }
  return null;
}

/** Only an Admin may upload or delete sheets. Authenticated CHED users may
 *  read approval-list references through GET. Returns the admin's auth user
 *  id on success so uploads can record who uploaded the sheet (uploaded_by
 *  FK -> users.auth_user_id), or an error message string. */
async function assertAdmin(req: Request): Promise<{ authUserId: string } | string> {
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
  const { data: row } = await svc.from("users").select("role").eq("auth_user_id", data.user.id).maybeSingle();
  if (!row || row.role !== "Admin") return "Only admins can manage uploaded files.";
  return { authUserId: data.user.id };
}

async function assertAuthenticated(req: Request) {
  const token = getToken(req);
  if (!token) return "Not authenticated.";
  const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await svc.auth.getUser();
  return error || !data.user ? "Session expired. Please log in again." : true;
}

/** Service-role client for the imported_sheets table (Admin-only writes are
 *  enforced by assertAdmin above, exactly like the old bucket writes). */
function serviceDb(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: Request) {
  const auth = await assertAdmin(req);
  if (typeof auth === "string") return NextResponse.json({ error: auth }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Upload must be multipart/form-data." }, { status: 400 });
  }

  const scope = String(form.get("scope") || "applications");
  if (!SCOPES.has(scope)) {
    return NextResponse.json({ error: `Unknown upload scope "${scope}".` }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file chosen." }, { status: 400 });

  const suffix = path.extname(file.name).toLowerCase();
  if (!ALLOWED.includes(suffix)) {
    return NextResponse.json(
      { error: `Unsupported file type "${suffix || "(none)"}". Use .csv or .xlsx.` },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File must be 20 MB or smaller." }, { status: 400 });
  }

  let payload: Record<string, unknown>;
  const fileBytes = Buffer.from(await file.arrayBuffer());
  if (process.env.ML_URL) {
    let response: Response;
    try {
      response = await fetch(`${process.env.ML_URL.replace(/\/+$/, "")}/parse-sheet`, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: fileBytes,
        // Cold start (~50 s, free tier) + reading a 20 MB workbook: the old
        // 50 s abort killed the import whenever Render was asleep.
        signal: AbortSignal.timeout(240_000),
      });
    } catch (err: unknown) {
      return NextResponse.json(
        { error: `Could not reach the ML sheet reader: ${err instanceof Error ? err.message : "request failed"}` },
        { status: 502 },
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = await response.json() as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "The ML sheet reader returned an invalid response." }, { status: 502 });
    }
    if (!response.ok || parsed.ok !== true) {
      const error = String(parsed.detail || parsed.error || "Could not read this file.");
      const status = response.status >= 400 && response.status < 500 ? response.status : 502;
      return NextResponse.json({ error }, { status });
    }
    payload = parsed;
  } else {
    if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
      return NextResponse.json({ error: "The Vercel ML_URL service binding is not configured." }, { status: 503 });
    }
    let pythonBin: string;
    try {
      pythonBin = resolvePython();
    } catch (err: unknown) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Python unavailable." }, { status: 500 });
    }
    const tool = resolveReader();
    if (!tool) {
      return NextResponse.json({ error: "backend/ml/read_sheet.py was not found next to the app." }, { status: 500 });
    }

    const workDir = mkdtempSync(path.join(tmpdir(), "sheet-"));
    // Keep the original extension: read_sheet.py dispatches on it.
    const savedPath = path.join(workDir, `upload${suffix}`);
    try {
      writeFileSync(savedPath, fileBytes);
      const result = spawnSync(/* turbopackIgnore: true */ pythonBin, [tool.reader, savedPath], {
        windowsHide: true,
        timeout: 45000,
        maxBuffer: 64 * 1024 * 1024,
        encoding: "utf-8",
        cwd: tool.cwd,
      });

      const stdout = (result.stdout || "").trim();
      if (!stdout) {
        const detail = (result.stderr || "").trim().split("\n").slice(-4).join(" ");
        return NextResponse.json(
          { error: detail || `Reader exited with code ${result.status ?? "unknown"}.` },
          { status: 500 },
        );
      }

      try {
        payload = JSON.parse(stdout) as Record<string, unknown>;
      } catch {
        return NextResponse.json({ error: "Reader returned unreadable output." }, { status: 500 });
      }
    } finally {
      try {
        rmSync(workDir, { recursive: true, force: true });
      } catch {
        // temp cleanup is best-effort
      }
    }
  }

  if (payload.ok !== true) {
    return NextResponse.json({ error: String(payload.error || "Could not read this file.") }, { status: 400 });
  }

  const importId = randomUUID();
  const sheet = {
    ...payload,
    import_id: importId,
    file_name: file.name,
    file_size: file.size,
  } as Record<string, unknown>;

  // Keep the upload so it survives a refresh: one imported_sheets row holding
  // the parsed sheet (restored by GET, removed by DELETE).
  let saveWarning: string | undefined;
  const db = serviceDb();
  if (!db) {
    saveWarning = "Could not save this file for later (a refresh will lose it): the server is missing SUPABASE_SERVICE_ROLE_KEY.";
  } else {
    const { error: saveErr } = await db.from("imported_sheets").insert({
      import_id: importId,
      scope,
      file_name: file.name,
      file_size: file.size,
      sheet_name: typeof payload.sheet === "string" ? payload.sheet : null,
      // Audit: which admin uploaded this sheet (FK -> users.auth_user_id).
      uploaded_by: auth.authUserId,
      payload: {
        columns: payload.columns,
        rows: payload.rows,
        row_count: payload.row_count,
        sheet: payload.sheet,
        years: payload.years,
        year_column: payload.year_column,
        year_kind: payload.year_kind,
        year_counts: payload.year_counts,
        group_column: payload.group_column,
      },
    });
    if (saveErr) {
      saveWarning = `Could not save this file for later (a refresh will lose it): ${saveErr.message}`;
    }
  }

  return NextResponse.json({ ...sheet, saved: !saveWarning, warning: saveWarning });
}

/** Restore every uploaded sheet for a page, straight from imported_sheets. */
export async function GET(req: Request) {
  const auth = await assertAuthenticated(req);
  if (auth !== true) return NextResponse.json({ error: auth }, { status: 401 });

  const scope = new URL(req.url).searchParams.get("scope") || "applications";
  if (!SCOPES.has(scope)) {
    return NextResponse.json({ error: `Unknown upload scope "${scope}".` }, { status: 400 });
  }

  const db = serviceDb();
  if (!db) return NextResponse.json({ error: "Server is missing SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 });

  const { data, error } = await db
    .from("imported_sheets")
    .select("import_id, file_name, file_size, sheet_name, payload, created_at")
    .eq("scope", scope)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sheets = ((data || []) as SheetRowRecord[]).flatMap((row) => {
    const payload = row.payload;
    if (!payload || !Array.isArray(payload.columns) || !Array.isArray(payload.rows)) return [];
    return [{
      ...payload,
      import_id: row.import_id,
      file_name: row.file_name,
      file_size: row.file_size ?? 0,
      updated_at: row.created_at,
      restored: true,
    }];
  });

  return NextResponse.json({ ok: true, restored: true, sheets });
}

/** Delete one saved upload, or all uploads for this scope, from imported_sheets. */
export async function DELETE(req: Request) {
  const auth = await assertAdmin(req);
  if (typeof auth === "string") return NextResponse.json({ error: auth }, { status: 401 });

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") || "applications";
  if (!SCOPES.has(scope)) {
    return NextResponse.json({ error: `Unknown upload scope "${scope}".` }, { status: 400 });
  }

  const db = serviceDb();
  if (!db) return NextResponse.json({ error: "Server is missing SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 });

  const importId = url.searchParams.get("import_id");
  let query = db.from("imported_sheets").delete().eq("scope", scope);
  if (importId) query = query.eq("import_id", importId);
  const { data, error } = await query.select("import_id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, deleted: data?.length ?? 0 });
}
