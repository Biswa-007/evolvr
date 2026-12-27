import { createClient } from "@/lib/supabase/client";

/**
 * Records that the current user opened the app on today's local calendar date.
 * Fire-and-forget: errors are logged to console only and never surfaced to the UI.
 * No XP is awarded.
 */
export async function recordDailyPresence(): Promise<void> {
  try {
    const supabase = createClient();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const { error } = await supabase.rpc("record_daily_presence", {
      p_timezone: timezone,
    });
    if (error) {
      console.error("[presence] record_daily_presence error:", error.message);
    }
  } catch (err) {
    console.error("[presence] unexpected error recording presence:", err);
  }
}
