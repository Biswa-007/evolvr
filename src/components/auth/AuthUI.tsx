"use client";

import { useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Swords } from "lucide-react";
import { cn } from "@/lib/utils";

export const AUTH_INPUT_BASE =
  "w-full min-h-[44px] rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] py-2.5 text-sm text-[var(--rpg-text)] placeholder:text-[var(--rpg-dim)] transition-colors focus:border-[var(--rpg-gold)]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rpg-gold)]/30";

export const AUTH_PRIMARY_BTN =
  "rpg-btn-gold flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[var(--rpg-copper)] bg-[var(--rpg-gold)] px-4 py-2.5 text-sm font-bold tracking-wide text-[var(--rpg-bg-deep)] transition-all hover:opacity-95 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] disabled:cursor-not-allowed disabled:opacity-55";

export const AUTH_SECONDARY_BTN =
  "flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-4 py-2.5 text-sm font-medium text-[var(--rpg-text)] transition-colors hover:border-[var(--rpg-border)] hover:bg-[var(--rpg-panel-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] disabled:cursor-not-allowed disabled:opacity-55";

interface AuthErrorLike {
  message?: string | null;
  code?: string | null;
  status?: number | null;
  name?: string | null;
}

export function isRateLimitError(err: AuthErrorLike): boolean {
  const msg = err.message?.toLowerCase() ?? "";
  return (
    err.status === 429 ||
    err.code === "over_request_rate_limit" ||
    err.code === "over_email_send_rate_limit" ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  );
}

export function isNetworkError(err: AuthErrorLike): boolean {
  const msg = err.message?.toLowerCase() ?? "";
  return (
    err.name === "AuthRetryableFetchError" ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("load failed")
  );
}

export function cleanAuthMessage(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === "{}") return null;
  return trimmed;
}

export function AuthShell({
  subtitle = "Transform your life like an RPG character.",
  children,
}: {
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-8">
      <div className="w-full max-w-[416px]">
        <div className="mb-7 flex flex-col items-center gap-2 text-center">
          <div className="rpg-panel rpg-gold-border flex h-13 w-13 items-center justify-center rounded-md bg-[var(--rpg-panel)]">
            <Swords size={22} className="text-[var(--rpg-gold)]" aria-hidden="true" />
          </div>
          <h1 className="font-pixel text-3xl font-bold tracking-[0.14em] uppercase text-[var(--rpg-gold)]">
            EVOLVR
          </h1>
          <p className="text-xs text-[var(--rpg-muted)]">{subtitle}</p>
        </div>

        <div className="rpg-panel rpg-gold-border p-6 sm:p-7">{children}</div>
      </div>
    </main>
  );
}

export function AuthBanner({
  variant,
  message,
}: {
  variant: "error" | "success";
  message: string;
}) {
  const isError = variant === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live="polite"
      className={cn(
        "flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs leading-relaxed",
        isError
          ? "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          : "border-[var(--status-success)]/40 bg-[var(--status-success)]/10 text-[var(--status-success)]"
      )}
    >
      {isError ? (
        <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      )}
      <span>{message}</span>
    </div>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  autoFocus?: boolean;
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder = "Enter password",
  autoComplete = "current-password",
  required = true,
  minLength,
  autoFocus = false,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
      >
        {label}
      </label>
      <div className="relative">
        <Lock
          size={15}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--rpg-dim)]"
        />
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={required}
          minLength={minLength}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(AUTH_INPUT_BASE, "pr-12 pl-9")}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute top-1/2 right-0.5 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-md text-[var(--rpg-dim)] transition-colors hover:text-[var(--rpg-text)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--rpg-gold)]"
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
