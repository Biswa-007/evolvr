import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildLoginErrorRedirect,
  resolveRedirectOrigin,
} from "@/lib/supabase/auth-urls";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const redirectOrigin = resolveRedirectOrigin(request, origin);

  const upstreamError = searchParams.get("error");
  if (upstreamError) {
    return NextResponse.redirect(
      buildLoginErrorRedirect(
        redirectOrigin,
        "recovery_failed",
        searchParams.get("error_description")
      )
    );
  }

  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${redirectOrigin}/update-password`);
    }
  }

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: "recovery",
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(`${redirectOrigin}/update-password`);
    }
  }

  return NextResponse.redirect(buildLoginErrorRedirect(redirectOrigin, "recovery_failed"));
}
