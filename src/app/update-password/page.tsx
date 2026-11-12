"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  AUTH_PRIMARY_BTN,
  AUTH_SECONDARY_BTN,
  AuthBanner,
  AuthShell,
  PasswordField,
  isNetworkError,
  isRateLimitError,
} from "@/components/auth/AuthUI";

type PageStatus = "checking" | "ready" | "missing_session" | "success";

export default function UpdatePasswordPage() {
  const [status, setStatus] = useState<PageStatus>("checking");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      try {
        const supabase = createClient();
        const { data, error: userError } = await supabase.auth.getUser();
        if (cancelled) return;

        if (userError || !data.user) {
          setStatus("missing_session");
          return;
        }

        setUserEmail(data.user.email ?? null);
        setStatus("ready");
      } catch {
        if (!cancelled) {
          setStatus("missing_session");
        }
      }
    }

    verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status !== "success") return;
    const timer = window.setTimeout(() => {
      window.location.assign("/");
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        if (isNetworkError(updateError)) {
          setError("Network error. Check your connection and try again.");
        } else if (isRateLimitError(updateError)) {
          setError("Too many attempts. Please wait a moment and try again.");
        } else if (
          updateError.code === "session_not_found" ||
          updateError.status === 401 ||
          /auth session missing/i.test(updateError.message ?? "")
        ) {
          setStatus("missing_session");
          setSubmitting(false);
          return;
        } else if (
          updateError.code === "same_password" ||
          /different from the old password/i.test(updateError.message ?? "")
        ) {
          setError("Please choose a different password from your current one.");
        } else if (updateError.code === "weak_password") {
          setError("Please choose a stronger password (at least 8 characters).");
        } else {
          setError("Could not update password. Please request a new reset link and try again.");
        }
        setSubmitting(false);
        return;
      }

      setStatus("success");
    } catch {
      setError("Network error. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="Account security and password setup.">
      {status === "checking" && (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Loader2
            size={26}
            className="animate-spin text-[var(--rpg-gold)]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-[var(--rpg-text)]">
            Verifying your session...
          </p>
        </div>
      )}

      {status === "missing_session" && (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10">
            <AlertTriangle
              size={22}
              className="text-[var(--status-danger)]"
              aria-hidden="true"
            />
          </div>
          <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
            Recovery link expired or invalid
          </h2>
          <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
            Your recovery session could not be verified or has already been used. Return to Sign In
            and select Forgot password? to request a new link.
          </p>
          <Link href="/login" className={cn(AUTH_PRIMARY_BTN, "mt-2")}>
            Back to Sign In
          </Link>
        </div>
      )}

      {status === "success" && (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <CheckCircle2
            size={34}
            className="text-[var(--status-success)]"
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
            Password updated
          </h2>
          <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
            Your password has been saved. Redirecting you into Evolvr...
          </p>
          <Link href="/" className={cn(AUTH_PRIMARY_BTN, "mt-2")}>
            Enter Evolvr
          </Link>
        </div>
      )}

      {status === "ready" && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              size={18}
              className="mt-0.5 shrink-0 text-[var(--rpg-gold)]"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
                Set your password
              </h2>
              <p className="mt-0.5 text-xs text-[var(--rpg-muted)]">
                {userEmail
                  ? `Updating password for ${userEmail}.`
                  : "Choose a strong password of at least 8 characters."}
              </p>
            </div>
          </div>

          {error && <AuthBanner variant="error" message={error} />}

          <PasswordField
            id="up-password"
            label="New Password"
            value={password}
            onChange={setPassword}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            minLength={8}
            autoFocus
          />

          <PasswordField
            id="up-confirm"
            label="Confirm New Password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repeat your new password"
            autoComplete="new-password"
            minLength={8}
          />

          <button type="submit" disabled={submitting} className={AUTH_PRIMARY_BTN}>
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <span>Updating password...</span>
              </>
            ) : (
              "Save Password"
            )}
          </button>

          <Link href="/" className={AUTH_SECONDARY_BTN}>
            Return to Evolvr
          </Link>
        </form>
      )}
    </AuthShell>
  );
}
