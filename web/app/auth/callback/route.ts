import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { isFirstSignIn } from "@/lib/track";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/builder";

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const target = new URL(next, request.url);
      // First sign-in of a new account: SignupTracker (root layout) fires the
      // `signup` event on the next page and removes the flag.
      if (isFirstSignIn(data.user)) target.searchParams.set("signup", "1");
      return NextResponse.redirect(target);
    }
  }

  // Auth failed — redirect to login with error
  return NextResponse.redirect(new URL("/login?error=auth_failed", request.url));
}
