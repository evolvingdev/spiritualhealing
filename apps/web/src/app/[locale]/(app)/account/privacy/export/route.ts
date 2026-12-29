import type { NextRequest } from 'next/server';
import { getServerEnv } from '@/config/server-env';
import { localeOf, redirectToPage } from '@/features/auth/route-redirects';
import { startExport } from '@/features/privacy/data-export';
import { createUserQuery } from '@/lib/api/api-client';

const PAGE = '/account/privacy';

/**
 * Downloads everything we hold about the person asking. A POST from our own page only: session
 * cookies are SameSite=Lax, and the origin is checked besides, so no other site can start one.
 */
export async function POST(
  request: NextRequest,
  { params }: { readonly params: Promise<{ readonly locale: string }> },
): Promise<Response> {
  if (request.headers.get('origin') !== new URL(getServerEnv().siteUrl).origin) {
    return new Response(null, { status: 403 });
  }
  const locale = localeOf(request, (await params).locale);
  const now = new Date();
  const start = await startExport(await createUserQuery(), now);
  if (!start.ok) {
    const isSignInNeeded = ['reauthentication_required', 'authentication_required'].includes(
      start.failure.code,
    );
    return redirectToPage(locale, PAGE, {
      notice: isSignInNeeded ? 'signInAgain' : 'exportFailed',
    });
  }
  const encoder = new TextEncoder();
  const { file } = start;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      // If a later piece fails, this throws and the browser reports a failed download, rather
      // than keeping a file that only looks complete.
      const { done, value } = await file.next();
      if (done === true) {
        controller.close();
      } else {
        controller.enqueue(encoder.encode(value));
      }
    },
    async cancel() {
      await file.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="spiriteal-data-${now.toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
