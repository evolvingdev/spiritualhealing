import type { ReactNode } from 'react';
import { PublicShell } from '@/features/navigation/public-shell';

/**
 * Pages anyone may open. There is no `loading.tsx` here on purpose: without one, a practitioner
 * who does not exist is a real 404, which search engines need.
 */
export default function PublicLayout({ children }: { readonly children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
