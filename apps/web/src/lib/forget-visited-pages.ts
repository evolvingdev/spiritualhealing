import { revalidatePath } from 'next/cache';

/**
 * Makes the browser fetch every page again, including the ones its Back button leads to. Next.js
 * keeps visited pages in memory: without this, Back would show an entry that has been deleted, or
 * an older text that saving once more would put in place of the newer one. For server actions.
 */
export function forgetVisitedPages(): void {
  revalidatePath('/', 'layout');
}
