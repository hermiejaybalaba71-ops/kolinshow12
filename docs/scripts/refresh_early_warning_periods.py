"""Backward-compatible wrapper for the GPA-based alert refresh.

The earlier period/projection script is obsolete: early warning now reads only
registrar_student_gpa.gpa and applies ((5 - GPA) / 4) x 100 < 93. This wrapper
keeps old documentation commands working.

Usage:  py -3 docs/scripts/refresh_early_warning_periods.py
"""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).with_name("refresh_gpa_based_alerts.py")), run_name="__main__")
