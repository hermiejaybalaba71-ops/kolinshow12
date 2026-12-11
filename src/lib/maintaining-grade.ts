/**
 * Single source of truth for the CHED 93% maintaining-grade rule.
 *
 * The 93% is a PERCENTAGE, not a GPA. The simulated database stores the GPA
 * on the Philippine 1.00-5.00 scale (lower is better). The percentage used by
 * the early-warning rule is derived from that GPA:
 *
 *     percentage = ((5 - GPA) / 4) x 100
 *
 * A scholar maintains the requirement when the percentage is >= 93, which is
 * the same as a GPA of 1.28 or better. No faculty-encoded grades and no
 * projected period grades are part of this rule.
 */

export const MAINTAINING_GRADE_PCT = 93;
export const GPA_SCALE_BEST = 1;
export const GPA_SCALE_WORST = 5;
/** Worst GPA that still converts to 93% or higher: 5 - (0.93 x 4) = 1.28. */
export const MAX_MAINTAINING_GWA = 1.28;
/** The only grade source used by the early-warning rule. */
export const SIMULATED_GPA_SOURCE = "Simulated database GPA (1.00–5.00 scale)";

export function gwaToPercentage(gwa: number): number {
  return ((GPA_SCALE_WORST - gwa) / (GPA_SCALE_WORST - GPA_SCALE_BEST)) * 100;
}

export function isBelowMaintainingGrade(gwa: number): boolean {
  return Number.isFinite(gwa) && gwaToPercentage(gwa) < MAINTAINING_GRADE_PCT;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Programs marked by the administrator as requiring the CHED 93% rule. */
export function requiresMaintainingGrade93(
  program: { requires_93_maintaining_grade?: boolean | null } | null | undefined
): boolean {
  return program?.requires_93_maintaining_grade === true;
}
