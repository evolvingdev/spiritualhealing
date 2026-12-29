import { notFound } from 'next/navigation';
import type { ApiResult } from './api-client';

/**
 * The data of a read a page cannot do without. Something missing, or belonging to someone else,
 * shows the not-found page; any other failure shows the error page, which offers a retry.
 */
export function unwrap<T>(result: ApiResult<T>): T {
  if (result.ok) {
    return result.data;
  }
  if (result.code === 'not_found') {
    notFound();
  }
  throw new Error(`The page's data could not be loaded: ${result.code}`);
}
