/** Reading what people type into tracking forms. Empty means "nothing to say", not an error. */
export function optionalText(text: string | undefined): string | null {
  const trimmed = text?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Undefined when empty, so that the schema says the field is required. */
export function requiredNumber(text: string | undefined): number | undefined {
  return text === undefined || text.trim() === '' ? undefined : Number(text);
}

export function optionalNumber(text: string | undefined): number | null {
  return requiredNumber(text) ?? null;
}
