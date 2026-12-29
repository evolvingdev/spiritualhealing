'use client';

import { useEffect } from 'react';
import { loadPage } from '@/lib/full-page-load';

/** Leaves the payment page, whose wider security policy must not follow the client elsewhere. */
export function FullPageRedirect({ url, label }: { readonly url: string; readonly label: string }) {
  useEffect(() => {
    loadPage(url);
  }, [url]);
  return (
    <p className="text-center">
      <a
        href={url}
        className="inline-flex min-h-touch items-center text-link underline underline-offset-4 hover:no-underline"
      >
        {label}
      </a>
    </p>
  );
}
