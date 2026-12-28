const MAX_NAME_PART_LENGTH = 40;
const FALLBACK_NAME_PART = 'practitioner';

/**
 * The public address of a profile. The random suffix keeps it unique and stops anyone claiming
 * another person's name; names in other scripts, which have no Latin letters, get a neutral word.
 */
export function buildPractitionerSlug(displayName: string, randomSuffix: string): string {
  const namePart = displayName
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_NAME_PART_LENGTH)
    .replace(/^-+|-+$/g, '');
  return `${namePart === '' ? FALLBACK_NAME_PART : namePart}-${randomSuffix}`;
}
