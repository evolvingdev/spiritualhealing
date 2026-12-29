import type { Locale } from './routing';

/** Each language is named in its own script, so people can find theirs whatever is showing. */
export const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = {
  'en-IN': 'English',
  'hi-IN': 'हिन्दी',
};
