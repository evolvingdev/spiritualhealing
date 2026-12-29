/**
 * Opens a page of this site the way typing its address would. A tab keeps the security policy it
 * was loaded with, so the payment page, whose policy differs, is entered and left like this.
 */
export function loadPage(url: string): void {
  window.location.assign(url);
}

/**
 * Whether this tab was opened on the page it shows, and so has that page's policy. Signing in on
 * the way to the payment page, for example, moves there without loading it.
 */
export function wasLoadedHere(): boolean {
  const [navigation] = performance.getEntriesByType('navigation');
  return navigation === undefined || new URL(navigation.name).pathname === window.location.pathname;
}
