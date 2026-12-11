"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/browser";

/**
 * Automatic logout after a period of inactivity.
 *
 * Any user activity (mouse movement, key press, click, scroll, touch) resets
 * the idle clock. When the user stays idle for the timeout, the session is
 * signed out and the browser returns to /login so an unattended workstation
 * cannot keep an authenticated session open.
 *
 * Mounted by the student, admin, faculty, and CHED layouts so every
 * role-protected screen shares the same inactivity policy (questionnaire
 * Security item 5: "the system logs me out after a period of inactivity").
 */

/** 15 minutes of inactivity before the session is closed. */
export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  "mousemove",
  "keydown",
  "mousedown",
  "touchstart",
  "scroll",
  "wheel",
];

export function useInactivityLogout(timeoutMs: number = INACTIVITY_TIMEOUT_MS) {
  const router = useRouter();

  useEffect(() => {
    let lastActivity = Date.now();
    let signedOut = false;

    const logout = async () => {
      if (signedOut) return;
      signedOut = true;
      try {
        await getSupabase().auth.signOut();
      } catch {
        // Even if the network call fails, leave the protected area.
      }
      router.push("/login");
    };

    const markActivity = () => {
      lastActivity = Date.now();
    };

    // A single ticker instead of resetting a timer on every mousemove.
    // Tick at most every 30s (or a third of the timeout for shorter policies).
    const tickMs = Math.min(30_000, Math.max(1_000, Math.floor(timeoutMs / 3)));
    const ticker = setInterval(() => {
      if (Date.now() - lastActivity >= timeoutMs) {
        clearInterval(ticker);
        void logout();
      }
    }, tickMs);

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, markActivity, { passive: true, capture: true });
    }

    return () => {
      clearInterval(ticker);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, markActivity, { capture: true });
      }
    };
  }, [router, timeoutMs]);
}
