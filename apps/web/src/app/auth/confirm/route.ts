import type { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isAuthAttemptAllowed } from '@/features/auth/auth-attempts';
import { takeReturnPath } from '@/features/auth/return-path';
import { localeOf, redirectToPage } from '@/features/auth/route-redirects';
import { createSupabaseServerClient } from '@/lib/supabase/server-client';

const confirmationSchema = z.object({
  token_hash: z.string().min(1).max(512),
  type: z.enum(['email', 'signup', 'recovery', 'email_change']),
});

/**
 * Completes the links Supabase emails (sign-up confirmation, password recovery, email change):
 * verifies the one-time token hash and starts the session. The next page then sends a new
 * user through onboarding, and a recovered user to choose a new password.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const locale = localeOf(request);
  const parsed = confirmationSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return redirectToPage(locale, '/sign-in', { error: 'link_invalid' });
  }
  if (!(await isAuthAttemptAllowed('verify-code'))) {
    return redirectToPage(locale, '/sign-in', { error: 'rate_limited' });
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: parsed.data.type,
    token_hash: parsed.data.token_hash,
  });
  if (error !== null) {
    return redirectToPage(locale, '/sign-in', { error: 'link_invalid' });
  }
  switch (parsed.data.type) {
    case 'email_change':
      return redirectToPage(locale, '/account/security', { notice: 'emailConfirmed' });
    case 'recovery':
      return redirectToPage(locale, '/reset-password');
    case 'email':
    case 'signup':
      return redirectToPage(locale, await takeReturnPath());
  }
}
