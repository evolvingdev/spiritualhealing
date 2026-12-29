import { NextIntlClientProvider, type Messages } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

type Namespace = keyof Messages;

/** Used by components that can appear on any page: form plumbing, navigation, the error page. */
const SHARED_NAMESPACES: readonly Namespace[] = [
  'Common',
  'ErrorPage',
  'Errors',
  'FieldErrors',
  'Fields',
  'Navigation',
  'Reauthentication',
];

export interface ClientMessagesProps {
  /** What the client components inside need, besides the shared namespaces. */
  readonly namespaces?: readonly Namespace[];
  readonly children: ReactNode;
}

/**
 * Gives client components their translations. Only the namespaces a page needs are sent to the
 * browser: the whole catalogue would grow every page with every feature. Server components read
 * the full catalogue and need none of this.
 */
export async function ClientMessages({ namespaces = [], children }: ClientMessagesProps) {
  const messages = await getMessages();
  const wanted = new Set<string>([...SHARED_NAMESPACES, ...namespaces]);
  return (
    <NextIntlClientProvider
      messages={Object.fromEntries(Object.entries(messages).filter(([name]) => wanted.has(name)))}
    >
      {children}
    </NextIntlClientProvider>
  );
}
