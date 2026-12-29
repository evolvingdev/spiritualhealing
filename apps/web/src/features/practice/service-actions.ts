'use server';

import {
  createServiceRequestSchema,
  practitionerServiceSchema,
  updateServiceRequestSchema,
} from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { queryApi, type ApiResult } from '@/lib/api/api-client';
import { rupeesToPaise } from '@/lib/format/money';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields } from '@/lib/forms/form-data';

const FIELD_ERRORS = { priceMinor: 'invalidPrice' } as const;
const serviceIdSchema = z.uuid();

/** The typed fields as the API expects them. Anything unreadable stays invalid for the schema. */
function readServiceFields(fields: Readonly<Record<string, string>>) {
  return {
    title: fields.title,
    description: fields.description ?? '',
    durationMinutes: readNumber(fields.durationMinutes),
    bufferMinutes: readNumber(fields.bufferMinutes),
    priceMinor: readPrice(fields.price ?? ''),
  };
}

/** Text that is not an amount becomes one the schema refuses, so it is reported, not ignored. */
function readPrice(text: string): number | undefined {
  return text.trim() === '' ? undefined : (rupeesToPaise(text) ?? -1);
}

function readNumber(text: string | undefined): number | undefined {
  return text === undefined || text.trim() === '' ? undefined : Number(text);
}

async function finish(result: ApiResult<unknown>): Promise<ActionState<never>> {
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  return redirect({
    href: { pathname: '/practice/services', query: { notice: 'serviceSaved' } },
    locale: await getLocale(),
  });
}

export async function createService(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = parseFields(
    createServiceRequestSchema,
    readServiceFields(readTextFields(formData)),
    FIELD_ERRORS,
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  return finish(
    await queryApi({
      method: 'POST',
      path: '/practitioner/services',
      body: parsed.data,
      responseSchema: practitionerServiceSchema,
    }),
  );
}

/** Existing bookings keep the price and length they were made with; the API guarantees it. */
export async function updateService(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const serviceId = serviceIdSchema.safeParse(fields.serviceId);
  const parsed = parseFields(
    updateServiceRequestSchema,
    { ...readServiceFields(fields), isActive: fields.isActive === 'on' },
    FIELD_ERRORS,
  );
  if (!serviceId.success || !parsed.success) {
    return actionError('validation_error', {
      fieldErrors: parsed.success ? {} : parsed.fieldErrors,
    });
  }
  return finish(
    await queryApi({
      method: 'PATCH',
      path: `/practitioner/services/${serviceId.data}`,
      body: parsed.data,
      responseSchema: practitionerServiceSchema,
    }),
  );
}
