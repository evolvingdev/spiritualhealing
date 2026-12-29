import type { ReactNode } from 'react';
import { VisitorShell } from '@/components/brand/visitor-shell';
import { getMe } from '@/features/account/account-queries';
import { SessionShell } from './session-shell';

/** Public pages look like the rest of the app to someone who is signed in. */
export async function PublicShell({ children }: { readonly children: ReactNode }) {
  const me = await getMe();
  const isSignedOut = !me.ok && me.code === 'authentication_required';
  return isSignedOut ? (
    <VisitorShell>
      <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
    </VisitorShell>
  ) : (
    <SessionShell>{children}</SessionShell>
  );
}
