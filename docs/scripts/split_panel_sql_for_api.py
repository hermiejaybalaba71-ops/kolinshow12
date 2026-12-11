from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
src = (BASE / "docs/scripts/sql/panel_critique_fixes.sql").read_text(encoding="utf-8")
marker = "-- 9. DATA FIXES (safe to re-run) -- applied together with the schema above"
if marker not in src:
    raise RuntimeError("split marker not found")
schema, data = src.split(marker, 1)

header = (
    "-- panel_critique_fixes_schema.sql -- MAIN Supabase (schema/enum only)\n"
    "-- Applied as a separate committed query so new enum values can be used by the data fix.\n\n"
)
(BASE / "docs/scripts/sql/panel_critique_fixes_schema.sql").write_text(
    header + schema, encoding="utf-8"
)
(BASE / "docs/scripts/sql/panel_critique_fixes_data.sql").write_text(
    "-- panel_critique_fixes_data.sql -- MAIN Supabase (data fixes, run after schema)\n"
    "-- Safe to re-run.\n\n" + marker + data,
    encoding="utf-8",
)
print("Created panel_critique_fixes_schema.sql and panel_critique_fixes_data.sql")
