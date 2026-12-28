/** What a profile still needs before clients can find it and book. */
export type PublicationRequirement = 'meeting_url' | 'service' | 'availability';

export interface PublicationReadiness {
  readonly hasMeetingUrl: boolean;
  readonly activeServiceCount: number;
  /** Weekly hours, or extra hours still to come. */
  readonly hasAvailability: boolean;
}

export function findMissingForPublication({
  hasMeetingUrl,
  activeServiceCount,
  hasAvailability,
}: PublicationReadiness): PublicationRequirement[] {
  const missing: PublicationRequirement[] = [];
  if (!hasMeetingUrl) {
    missing.push('meeting_url');
  }
  if (activeServiceCount === 0) {
    missing.push('service');
  }
  if (!hasAvailability) {
    missing.push('availability');
  }
  return missing;
}
