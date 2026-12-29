/** Reads a comma-separated answer. Line breaks and the Hindi full stop separate items too. */
export function splitList(text: string): string[] {
  return text
    .split(/[,\n।]/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
