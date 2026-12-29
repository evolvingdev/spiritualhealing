/** Names languages in the viewer's own language: `ta` is "Tamil", or "तमिल" in Hindi. */
export function languageNamer(locale: string): (code: string) => string {
  const names = new Intl.DisplayNames([locale], { type: 'language' });
  return (code) => names.of(code) ?? code;
}
