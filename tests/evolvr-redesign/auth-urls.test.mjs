import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  getAuthRedirectBaseUrl,
  getAuthCallbackUrl,
  getRecoveryCallbackUrl,
  sanitizeNextPath,
  resolveRedirectOrigin,
  buildLoginErrorRedirect,
} = await import("../../src/lib/supabase/auth-urls.ts");

function withEnvAndWindow(overrides, fn) {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const prevWindow = globalThis.window;

  try {
    if (overrides.env) {
      if ("NODE_ENV" in overrides.env) {
        if (overrides.env.NODE_ENV === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = overrides.env.NODE_ENV;
      }
      if ("NEXT_PUBLIC_SITE_URL" in overrides.env) {
        if (overrides.env.NEXT_PUBLIC_SITE_URL === undefined) {
          delete process.env.NEXT_PUBLIC_SITE_URL;
        } else {
          process.env.NEXT_PUBLIC_SITE_URL = overrides.env.NEXT_PUBLIC_SITE_URL;
        }
      }
    }

    if (overrides.windowOrigin === null) {
      delete globalThis.window;
    } else if (overrides.windowOrigin !== undefined) {
      globalThis.window = { location: overrides.windowOrigin };
    }

    fn();
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;

    if (hadWindow) globalThis.window = prevWindow;
    else delete globalThis.window;
  }
}

test("sanitizeNextPath accepts safe relative paths and rejects open redirects", () => {
  assert.equal(sanitizeNextPath("/"), "/");
  assert.equal(sanitizeNextPath("/gym"), "/gym");
  assert.equal(
    sanitizeNextPath("/update-password?step=1"),
    "/update-password?step=1",
  );
  assert.equal(sanitizeNextPath("  /profile#build "), "/profile#build");

  assert.equal(sanitizeNextPath("//evil.com"), "/");
  assert.equal(sanitizeNextPath("/\\evil.com"), "/");
  assert.equal(sanitizeNextPath("https://evil.com"), "/");
  assert.equal(sanitizeNextPath("http://evil.com/login"), "/");
  assert.equal(sanitizeNextPath("javascript:alert(1)"), "/");
  assert.equal(sanitizeNextPath("/foo\r\nbar"), "/");
  assert.equal(sanitizeNextPath(""), "/");
  assert.equal(sanitizeNextPath("   "), "/");
  assert.equal(sanitizeNextPath(null), "/");
});

test("resolveRedirectOrigin validates forwarded headers in production and preserves fallback in development", () => {
  withEnvAndWindow({ env: { NODE_ENV: "development" } }, () => {
    const req = new Request("http://localhost:3000/auth/callback", {
      headers: {
        "x-forwarded-host": "evolvr-murex.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(
      resolveRedirectOrigin(req, "http://localhost:3000"),
      "http://localhost:3000",
    );
  });

  withEnvAndWindow({ env: { NODE_ENV: "production" } }, () => {
    const validReq = new Request("http://internal/auth/callback", {
      headers: {
        "x-forwarded-host": "evolvr-murex.vercel.app, proxy.internal",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(
      resolveRedirectOrigin(validReq, "https://fallback.example.com"),
      "https://evolvr-murex.vercel.app",
    );

    const badHostReq = new Request("http://internal/auth/callback", {
      headers: {
        "x-forwarded-host": "evil.com/redirect?to=bad",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(
      resolveRedirectOrigin(badHostReq, "https://fallback.example.com"),
      "https://fallback.example.com",
    );

    const injectedUserinfoReq = new Request("http://internal/auth/callback", {
      headers: {
        "x-forwarded-host": "good.com@evil.com",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(
      resolveRedirectOrigin(injectedUserinfoReq, "https://fallback.example.com"),
      "https://fallback.example.com",
    );

    const invalidProtoReq = new Request("http://internal/auth/callback", {
      headers: {
        "x-forwarded-host": "evolvr-murex.vercel.app",
        "x-forwarded-proto": "javascript",
      },
    });
    assert.equal(
      resolveRedirectOrigin(invalidProtoReq, "https://fallback.example.com"),
      "https://evolvr-murex.vercel.app",
    );
  });
});

test("getAuthRedirectBaseUrl keeps localhost local and enforces scheme for NEXT_PUBLIC_SITE_URL", () => {
  withEnvAndWindow(
    {
      env: { NEXT_PUBLIC_SITE_URL: "https://evolvr-murex.vercel.app/" },
      windowOrigin: { hostname: "localhost", origin: "http://localhost:3000" },
    },
    () => {
      assert.equal(getAuthRedirectBaseUrl(), "http://localhost:3000");
      assert.equal(
        getAuthCallbackUrl(),
        "http://localhost:3000/auth/callback",
      );
      assert.equal(
        getRecoveryCallbackUrl(),
        "http://localhost:3000/auth/recovery-callback",
      );
    },
  );

  withEnvAndWindow(
    {
      env: { NEXT_PUBLIC_SITE_URL: "https://evolvr-murex.vercel.app" },
      windowOrigin: { hostname: "127.0.0.1", origin: "http://127.0.0.1:3000" },
    },
    () => {
      assert.equal(getAuthRedirectBaseUrl(), "http://127.0.0.1:3000");
    },
  );

  withEnvAndWindow(
    {
      env: { NEXT_PUBLIC_SITE_URL: "evolvr-murex.vercel.app/" },
      windowOrigin: {
        hostname: "preview.vercel.app",
        origin: "https://preview.vercel.app",
      },
    },
    () => {
      assert.equal(
        getAuthRedirectBaseUrl(),
        "https://evolvr-murex.vercel.app",
      );
      assert.equal(
        getAuthCallbackUrl(),
        "https://evolvr-murex.vercel.app/auth/callback",
      );
    },
  );

  withEnvAndWindow(
    {
      env: { NEXT_PUBLIC_SITE_URL: undefined },
      windowOrigin: {
        hostname: "evolvr-murex.vercel.app",
        origin: "https://evolvr-murex.vercel.app/",
      },
    },
    () => {
      assert.equal(
        getAuthRedirectBaseUrl(),
        "https://evolvr-murex.vercel.app",
      );
    },
  );

  withEnvAndWindow(
    {
      env: { NEXT_PUBLIC_SITE_URL: "https://evolvr-murex.vercel.app" },
      windowOrigin: null,
    },
    () => {
      assert.equal(
        getAuthRedirectBaseUrl(),
        "https://evolvr-murex.vercel.app",
      );
    },
  );
});

test("buildLoginErrorRedirect formats error codes and strips empty descriptions", () => {
  assert.equal(
    buildLoginErrorRedirect("https://evolvr-murex.vercel.app", "auth_failed"),
    "https://evolvr-murex.vercel.app/login?error=auth_failed",
  );
  assert.equal(
    buildLoginErrorRedirect(
      "https://evolvr-murex.vercel.app",
      "recovery_failed",
      "{}",
    ),
    "https://evolvr-murex.vercel.app/login?error=recovery_failed",
  );
  assert.equal(
    buildLoginErrorRedirect(
      "https://evolvr-murex.vercel.app",
      "recovery_failed",
      "Link expired",
    ),
    "https://evolvr-murex.vercel.app/login?error=recovery_failed&error_description=Link+expired",
  );
});
