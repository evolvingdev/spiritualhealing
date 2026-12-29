import { z } from 'zod';
import { listSlots } from '@/features/directory/directory-queries';

const startSchema = z.iso.datetime();
const MINUTE_MS = 60_000;

export interface ChosenSlot {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly refundCutoffMinutes: number;
}

/** `taken` also covers what never was a free time. `unknown`: the API could not be asked. */
export type SlotChoice =
  | { readonly state: 'none' | 'taken' | 'unknown' }
  | { readonly state: 'free'; readonly slot: ChosenSlot };

/**
 * The time in `?start=`, and whether it is still free. If not, the visitor chooses again. The API
 * checks once more when the booking is made.
 */
export async function findChosenSlot(
  slug: string,
  serviceId: string,
  start: string | undefined,
): Promise<SlotChoice> {
  if (start === undefined) {
    return { state: 'none' };
  }
  const parsed = startSchema.safeParse(start);
  if (!parsed.success) {
    return { state: 'taken' };
  }
  const startsAt = new Date(parsed.data);
  const result = await listSlots(slug, serviceId, {
    startsAt,
    endsAt: new Date(startsAt.getTime() + MINUTE_MS),
  });
  if (!result.ok) {
    return { state: 'unknown' };
  }
  const slot = result.data.slots.find((free) => Date.parse(free.startsAt) === startsAt.getTime());
  return slot === undefined
    ? { state: 'taken' }
    : {
        state: 'free',
        slot: { ...slot, refundCutoffMinutes: result.data.refundCutoffMinutes },
      };
}

/** The last moment to cancel for a full refund, or null when it has already passed. */
export function refundDeadline({ startsAt, refundCutoffMinutes }: ChosenSlot): Date | null {
  const deadline = new Date(Date.parse(startsAt) - refundCutoffMinutes * MINUTE_MS);
  return deadline.getTime() > Date.now() ? deadline : null;
}
