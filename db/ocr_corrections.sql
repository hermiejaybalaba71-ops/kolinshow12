-- DEPRECATED / NOT REQUIRED: reviewer corrections are now stored inside
-- scholarship_applications.application_data.ocr_correction, so this table is
-- no longer created by the app. Kept only for historical reference.
--
-- Reviewer corrections for OCR-read annual income (BIR 1701-MS).
--
-- The original OCR reading stays in ranking_result.ocr_income. A correction is
-- stored in its own table so re-running "Execute AI Ranking" (which deletes and
-- re-inserts every ranking_result row) can never erase an admin's review. The
-- Next.js route uses the service role, so no client policies are granted.
--
-- Run this once in the Supabase SQL editor before using the Reviewer correction
-- box in /admin/ranking.

create table if not exists public.ocr_corrections (
  application_id bigint primary key,
  corrected_income numeric,
  original_ocr_income numeric,
  note text,
  reviewed_by text,
  reviewed_at timestamptz not null default now()
);

alter table public.ocr_corrections enable row level security;

comment on table public.ocr_corrections is
  'Admin-verified income overrides. Original OCR values remain in ranking_result.ocr_income and ranking_result.details.';
