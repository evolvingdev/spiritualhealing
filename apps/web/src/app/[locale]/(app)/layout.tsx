import type { ReactNode } from 'react';
import { SessionShell } from '@/features/navigation/session-shell';

/** Signed-in pages. Each page calls `requireAccount` itself, so it can say where to return. */
export default function SignedInLayout({ children }: { readonly children: ReactNode }) {
  return <SessionShell>{children}</SessionShell>;
}
