import { z } from 'zod';
import { listSlots } from '@/features/directory/directory-queries';

const startSchema = z.iso.datetime();
const MINUTE_MS = 60_000;

export interface ChosenSlot {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly refundCutoffMinutes: number;
  readonly practitionerTimeZone: string;
}

/**
 * The time in `?start=`, if it is still free. Null if it is not, or never was one: the visitor
 * then chooses again. The API checks once more when the booking is made.
 */
export async function findChosenSlot(
  slug: string,
  serviceId: string,
  start: string | undefined,
): Promise<ChosenSlot | null> {
  const parsed = startSchema.safeParse(start);
  if (!parsed.success) {
    return null;
  }
  const startsAt = new Date(parsed.data);
  const result = await listSlots(slug, serviceId, {
    startsAt,
    endsAt: new Date(startsAt.getTime() + MINUTE_MS),
  });
  if (!result.ok) {
    return null;
  }
  const slot = result.data.slots.find((free) => Date.parse(free.startsAt) === startsAt.getTime());
  return slot === undefined
    ? null
    : {
        ...slot,
        refundCutoffMinutes: result.data.refundCutoffMinutes,
        practitionerTimeZone: result.data.timeZone,
      };
}

/** The last moment to cancel for a full refund, or null when it has already passed. */
export function refundDeadline({ startsAt, refundCutoffMinutes }: ChosenSlot): Date | null {
  const deadline = new Date(Date.parse(startsAt) - refundCutoffMinutes * MINUTE_MS);
  return deadline.getTime() > Date.now() ? deadline : null;
}
