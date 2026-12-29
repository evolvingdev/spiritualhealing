import type { ReactNode } from 'react';
import { AppShell } from '@/components/brand/app-shell';
import { getMe } from '@/features/account/account-queries';
import { navigationFor } from './navigation';

/** The signed-in layout with this person's sections. Falls back to the account alone. */
export async function SessionShell({ children }: { readonly children: ReactNode }) {
  const me = await getMe();
  return <AppShell navigation={navigationFor(me.ok ? me.data.roles : [])}>{children}</AppShell>;
}
