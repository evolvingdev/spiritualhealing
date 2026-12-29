import type { z } from 'zod';
import type { FieldErrorKey } from './action-state';

/** Custom issue messages used by our schemas, mapped to translatable field errors. */
const CUSTOM_MESSAGE_KEYS: Readonly<Record<string, FieldErrorKey>> = {
  required: 'required',
  too_short: 'passwordTooShort',
  too_long: 'passwordTooLong',
  invalid_code: 'invalidCode',
  must_accept: 'mustAccept',
};

function fieldErrorKeyFor(issue: z.core.$ZodIssue): FieldErrorKey {
  const custom = CUSTOM_MESSAGE_KEYS[issue.message];
  if (custom !== undefined) {
    return custom;
  }
  switch (issue.code) {
    case 'invalid_format':
      return issue.format === 'email' ? 'invalidEmail' : 'invalidText';
    case 'too_small':
      return issue.origin === 'number' ? 'outOfRange' : 'required';
    case 'too_big':
      return issue.origin === 'number' ? 'outOfRange' : 'tooLong';
    case 'not_multiple_of':
      return 'outOfRange';
    case 'invalid_type':
    case 'invalid_value':
      return 'required';
    default:
      return 'invalidText';
  }
}

/** Only text fields of the form; files are never accepted by these actions. */
export function readTextFields(formData: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value === 'string' && !name.startsWith('$ACTION')) {
      fields[name] = value;
    }
  }
  return fields;
}

/** Every value of a repeated field, such as a group of checkboxes. */
export function readTextList(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value) => typeof value === 'string');
}

export type ParsedForm<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly fieldErrors: Record<string, FieldErrorKey> };

/** Validates form fields with a schema, producing one translatable error per field. */
export function parseForm<T>(schema: z.ZodType<T>, formData: FormData): ParsedForm<T> {
  return parseFields(schema, readTextFields(formData));
}

/**
 * The same, for a form whose fields were first shaped into numbers, lists or optional values.
 * `messages` replaces the general "check this" message of a field that has a better one.
 */
export function parseFields<T>(
  schema: z.ZodType<T>,
  fields: unknown,
  messages: Readonly<Record<string, FieldErrorKey>> = {},
): ParsedForm<T> {
  const result = schema.safeParse(fields);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const fieldErrors: Record<string, FieldErrorKey> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? 'form');
    const general = fieldErrorKeyFor(issue);
    fieldErrors[field] ??= general === 'required' ? general : (messages[field] ?? general);
  }
  return { success: false, fieldErrors };
}
