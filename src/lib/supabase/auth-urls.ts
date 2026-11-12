const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(:\d+)?$/;

function normalizeBaseUrl(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) return null;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolves the base origin for Supabase auth email redirects.
 * Local browser sessions (localhost / 127.0.0.1) always stay on local origin
 * even if NEXT_PUBLIC_SITE_URL is configured for production.
 */
export function getAuthRedirectBaseUrl(): string {
  if (typeof window !== "undefined") {
    const { hostname, origin } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
      return origin.replace(/\/+$/, "");
    }
    return normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? origin.replace(/\/+$/, "");
  }

  return normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? "http://localhost:3000";
}

export function getAuthCallbackUrl(): string {
  return `${getAuthRedirectBaseUrl()}/auth/callback`;
}

export function getRecoveryCallbackUrl(): string {
  return `${getAuthRedirectBaseUrl()}/auth/recovery-callback`;
}

/**
 * Restricts post-auth redirect targets to same-origin relative paths,
 * blocking open redirects such as https://... or //evil.example or /\evil.
 */
export function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/";
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return "/";
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost" || parsed.pathname.startsWith("//")) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

/**
 * Resolves the safe redirect origin for server Route Handlers behind proxies.
 */
export function resolveRedirectOrigin(request: Request, fallbackOrigin: string): string {
  if (process.env.NODE_ENV === "development") {
    return fallbackOrigin;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (!forwardedHost || !VALID_HOST_RE.test(forwardedHost)) {
    return fallbackOrigin;
  }

  const rawProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = rawProto === "http" || rawProto === "https" ? rawProto : "https";
  return `${proto}://${forwardedHost}`;
}

export function buildLoginErrorRedirect(
  redirectOrigin: string,
  errorCode: "auth_failed" | "recovery_failed",
  errorDescription?: string | null
): string {
  const params = new URLSearchParams({ error: errorCode });
  const description = errorDescription?.trim();
  if (description && description !== "{}") {
    params.set("error_description", description);
  }
  return `${redirectOrigin}/login?${params.toString()}`;
}
