/**
 * Opens a page of this site the way typing its address would. A tab keeps the security policy it
 * was loaded with, so the payment page, whose policy differs, is entered and left like this.
 */
export function loadPage(url: string): void {
  window.location.assign(url);
}
