"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Mail, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl, getRecoveryCallbackUrl } from "@/lib/supabase/auth-urls";
import { cn } from "@/lib/utils";
import {
  AUTH_INPUT_BASE,
  AUTH_PRIMARY_BTN,
  AUTH_SECONDARY_BTN,
  AuthBanner,
  AuthShell,
  PasswordField,
  cleanAuthMessage,
  isNetworkError,
  isRateLimitError,
} from "@/components/auth/AuthUI";

type AuthTab = "signin" | "create" | "magic";

interface LoginFormProps {
  initialError?: string | null;
}

const TABS: { id: AuthTab; label: string }[] = [
  { id: "signin", label: "Sign In" },
  { id: "create", label: "Create Account" },
  { id: "magic", label: "Magic Link" },
];

export function LoginForm({ initialError = null }: LoginFormProps) {
  const [tab, setTab] = useState<AuthTab>("signin");

  // Sign In state (default mode)
  const [siEmail, setSiEmail] = useState("");
  const [siPassword, setSiPassword] = useState("");
  const [siLoading, setSiLoading] = useState(false);
  const [siError, setSiError] = useState<string | null>(cleanAuthMessage(initialError));

  // Forgot Password inline state
  const [forgotMode, setForgotMode] = useState(false);
  const [fpEmail, setFpEmail] = useState("");
  const [fpLoading, setFpLoading] = useState(false);
  const [fpSent, setFpSent] = useState(false);
  const [fpError, setFpError] = useState<string | null>(null);

  // Create Account state
  const [caDisplayName, setCaDisplayName] = useState("");
  const [caEmail, setCaEmail] = useState("");
  const [caPassword, setCaPassword] = useState("");
  const [caConfirm, setCaConfirm] = useState("");
  const [caLoading, setCaLoading] = useState(false);
  const [caError, setCaError] = useState<string | null>(null);
  const [caSuccess, setCaSuccess] = useState(false);

  // Magic Link state
  const [mlEmail, setMlEmail] = useState("");
  const [mlLoading, setMlLoading] = useState(false);
  const [mlError, setMlError] = useState<string | null>(null);
  const [mlSent, setMlSent] = useState(false);

  function switchTab(nextTab: AuthTab) {
    setTab(nextTab);
    setForgotMode(false);
    setFpError(null);
    setCaError(null);
    setMlError(null);
    if (nextTab === "magic" && !mlEmail && siEmail.trim()) {
      setMlEmail(siEmail.trim());
    }
  }

  function openForgotPassword() {
    setForgotMode(true);
    setFpEmail(siEmail.trim());
    setFpSent(false);
    setFpError(null);
    setSiError(null);
  }

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    const email = siEmail.trim();
    if (!email || !siPassword) {
      setSiError("Please enter your email and password.");
      return;
    }

    setSiLoading(true);
    setSiError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: siPassword,
      });

      if (error) {
        if (isNetworkError(error)) {
          setSiError("Network error. Check your connection and try again.");
        } else if (isRateLimitError(error)) {
          setSiError("Too many sign-in attempts. Please wait a moment and try again.");
        } else if (
          error.code === "email_not_confirmed" ||
          /email not confirmed/i.test(error.message ?? "")
        ) {
          setSiError(
            "Please confirm your email address before signing in. Check your inbox for the verification link."
          );
        } else {
          // Generic error — never reveal whether an account exists or uses Magic Link only
          setSiError(
            "Incorrect email or password. If you previously used Magic Link, sign in via Magic Link or use Forgot password? to set one."
          );
        }
        setSiLoading(false);
        return;
      }

      window.location.assign("/");
    } catch {
      setSiError("Network error. Check your connection and try again.");
      setSiLoading(false);
    }
  }

  async function handleForgotPassword(e: FormEvent) {
    e.preventDefault();
    const email = fpEmail.trim();
    if (!email) {
      setFpError("Please enter your email address.");
      return;
    }

    setFpLoading(true);
    setFpError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: getRecoveryCallbackUrl(),
      });

      if (error) {
        if (isNetworkError(error)) {
          setFpError("Network error. Check your connection and try again.");
          setFpLoading(false);
          return;
        }
        if (isRateLimitError(error)) {
          setFpError("Too many reset requests. Please wait a moment and try again.");
          setFpLoading(false);
          return;
        }
      }

      // Always show generic confirmation so account existence cannot be enumerated
      setFpSent(true);
    } catch {
      setFpError("Network error. Check your connection and try again.");
    } finally {
      setFpLoading(false);
    }
  }

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault();
    setCaError(null);

    const email = caEmail.trim();
    const displayName = caDisplayName.trim();

    if (!email) {
      setCaError("Please enter your email address.");
      return;
    }
    if (caPassword.length < 8) {
      setCaError("Password must be at least 8 characters.");
      return;
    }
    if (caPassword !== caConfirm) {
      setCaError("Passwords do not match.");
      return;
    }

    setCaLoading(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password: caPassword,
        options: {
          data: displayName ? { display_name: displayName } : undefined,
          emailRedirectTo: getAuthCallbackUrl(),
        },
      });

      if (error) {
        if (isNetworkError(error)) {
          setCaError("Network error. Check your connection and try again.");
        } else if (isRateLimitError(error)) {
          setCaError("Too many attempts. Please wait a moment and try again.");
        } else if (error.code === "weak_password") {
          setCaError("Please choose a stronger password (at least 8 characters).");
        } else {
          // Generic error — do not reveal whether the email is already registered
          setCaError("Could not create account. Please check your details and try again.");
        }
        setCaLoading(false);
        return;
      }

      if (data.session) {
        window.location.assign("/");
        return;
      }

      setCaSuccess(true);
      setCaLoading(false);
    } catch {
      setCaError("Network error. Check your connection and try again.");
      setCaLoading(false);
    }
  }

  async function handleMagicLink(e: FormEvent) {
    e.preventDefault();
    const email = mlEmail.trim();
    if (!email) {
      setMlError("Please enter your email address.");
      return;
    }

    setMlLoading(true);
    setMlError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: getAuthCallbackUrl(),
          shouldCreateUser: false,
        },
      });

      if (error) {
        if (isNetworkError(error)) {
          setMlError("Network error. Check your connection and try again.");
          setMlLoading(false);
          return;
        }
        if (isRateLimitError(error)) {
          setMlError("Too many requests. Please wait a moment and try again.");
          setMlLoading(false);
          return;
        }
      }

      // Generic confirmation — does not leak whether the address has an existing account
      setMlSent(true);
    } catch {
      setMlError("Network error. Check your connection and try again.");
    } finally {
      setMlLoading(false);
    }
  }

  return (
    <AuthShell>
      {/* Mode selector */}
      <div
        role="tablist"
        aria-label="Authentication methods"
        className="mb-6 grid grid-cols-3 gap-1 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-1"
      >
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => switchTab(item.id)}
              className={cn(
                "min-h-[44px] rounded-md border-b-2 px-2 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--rpg-gold)]",
                selected
                  ? "border-[var(--rpg-gold)] bg-[var(--rpg-panel-raised)] font-bold text-[var(--rpg-gold)]"
                  : "border-transparent font-medium text-[var(--rpg-muted)] hover:text-[var(--rpg-text)]"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Sign In (default view) */}
      {tab === "signin" && !forgotMode && (
        <form onSubmit={handleSignIn} className="flex flex-col gap-4" noValidate>
          {siError && <AuthBanner variant="error" message={siError} />}

          <div>
            <label
              htmlFor="si-email"
              className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
            >
              Email
            </label>
            <div className="relative">
              <Mail
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
              />
              <input
                id="si-email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                placeholder="you@example.com"
                value={siEmail}
                onChange={(e) => setSiEmail(e.target.value)}
                className={cn(AUTH_INPUT_BASE, "pr-3 pl-9")}
              />
            </div>
          </div>

          <PasswordField
            id="si-password"
            label="Password"
            value={siPassword}
            onChange={setSiPassword}
            placeholder="Your password"
            autoComplete="current-password"
          />

          <button type="submit" disabled={siLoading} className={AUTH_PRIMARY_BTN}>
            {siLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              "Sign In"
            )}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={openForgotPassword}
              className="min-h-[44px] px-1 text-xs text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              Forgot password?
            </button>
            <button
              type="button"
              onClick={() => switchTab("magic")}
              className="min-h-[44px] px-1 text-xs text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              Continue with Magic Link
            </button>
          </div>
        </form>
      )}

      {/* Forgot Password inline screen */}
      {tab === "signin" && forgotMode && (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
              Reset your password
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--rpg-muted)]">
              Enter your email address and we will send a password recovery link. Existing Magic
              Link users can also use this to set a password.
            </p>
          </div>

          {fpSent ? (
            <AuthBanner
              variant="success"
              message="If an account exists for that email, a password reset link is on its way. Check your inbox and open it on this device."
            />
          ) : (
            <form onSubmit={handleForgotPassword} className="flex flex-col gap-4" noValidate>
              {fpError && <AuthBanner variant="error" message={fpError} />}

              <div>
                <label
                  htmlFor="fp-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
                  />
                  <input
                    id="fp-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    className={cn(AUTH_INPUT_BASE, "pr-3 pl-9")}
                  />
                </div>
              </div>

              <button type="submit" disabled={fpLoading} className={AUTH_PRIMARY_BTN}>
                {fpLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Sending reset link...</span>
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => setForgotMode(false)}
            className={AUTH_SECONDARY_BTN}
          >
            Back to Sign In
          </button>
        </div>
      )}

      {/* Create Account */}
      {tab === "create" && (
        <>
          {caSuccess ? (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              <CheckCircle2
                size={34}
                className="text-[var(--status-success)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
                Check your email
              </h2>
              <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
                If this address is eligible for a new account, we sent a confirmation link to verify
                your email before you sign in.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCaSuccess(false);
                  setSiEmail(caEmail.trim());
                  switchTab("signin");
                }}
                className={cn(AUTH_PRIMARY_BTN, "mt-2")}
              >
                Go to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreateAccount} className="flex flex-col gap-3.5" noValidate>
              {caError && <AuthBanner variant="error" message={caError} />}

              <div>
                <label
                  htmlFor="ca-name"
                  className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
                >
                  Display Name{" "}
                  <span className="font-normal text-[var(--rpg-dim)]">(optional)</span>
                </label>
                <div className="relative">
                  <User
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
                  />
                  <input
                    id="ca-name"
                    type="text"
                    autoFocus
                    autoComplete="name"
                    placeholder="Adventurer name"
                    value={caDisplayName}
                    onChange={(e) => setCaDisplayName(e.target.value)}
                    className={cn(AUTH_INPUT_BASE, "pr-3 pl-9")}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ca-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
                  />
                  <input
                    id="ca-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={caEmail}
                    onChange={(e) => setCaEmail(e.target.value)}
                    className={cn(AUTH_INPUT_BASE, "pr-3 pl-9")}
                  />
                </div>
              </div>

              <PasswordField
                id="ca-password"
                label="Password"
                value={caPassword}
                onChange={setCaPassword}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
              />

              <PasswordField
                id="ca-confirm"
                label="Confirm Password"
                value={caConfirm}
                onChange={setCaConfirm}
                placeholder="Repeat your password"
                autoComplete="new-password"
                minLength={8}
              />

              <button
                type="submit"
                disabled={caLoading}
                className={cn(AUTH_PRIMARY_BTN, "mt-1")}
              >
                {caLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  "Create Account"
                )}
              </button>

              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={() => switchTab("signin")}
                  className="min-h-[44px] px-2 text-xs text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
                >
                  Already have an account?{" "}
                  <span className="font-semibold text-[var(--rpg-gold)]">Sign in</span>
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* Magic Link (alternative sign-in) */}
      {tab === "magic" && (
        <>
          {mlSent ? (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              <CheckCircle2
                size={34}
                className="text-[var(--status-success)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-base font-semibold text-[var(--rpg-text)]">
                Check your inbox
              </h2>
              <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
                If an eligible account exists for that email, a sign-in link has been sent. Open it
                on this device to continue.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMlSent(false);
                  setMlEmail("");
                }}
                className={cn(AUTH_SECONDARY_BTN, "mt-2")}
              >
                Try a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleMagicLink} className="flex flex-col gap-4" noValidate>
              {mlError && <AuthBanner variant="error" message={mlError} />}

              <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
                Enter your email to receive a one-click sign-in link for an existing account. New
                accounts can register under Create Account.
              </p>

              <div>
                <label
                  htmlFor="ml-email"
                  className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
                  />
                  <input
                    id="ml-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={mlEmail}
                    onChange={(e) => setMlEmail(e.target.value)}
                    className={cn(AUTH_INPUT_BASE, "pr-3 pl-9")}
                  />
                </div>
              </div>

              <button type="submit" disabled={mlLoading} className={AUTH_PRIMARY_BTN}>
                {mlLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Sending link...</span>
                  </>
                ) : (
                  "Send Magic Link"
                )}
              </button>

              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={() => switchTab("signin")}
                  className="min-h-[44px] px-2 text-xs text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
                >
                  Prefer a password?{" "}
                  <span className="font-semibold text-[var(--rpg-gold)]">Sign in with email</span>
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </AuthShell>
  );
}

export default LoginForm;
