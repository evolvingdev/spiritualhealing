import { describe, expect, it } from 'vitest';
import english from './en-IN.json';
import hindi from './hi-IN.json';

type Catalogue = Readonly<Record<string, Readonly<Record<string, string>>>>;

function keysOf(catalogue: Catalogue): string[] {
  return Object.entries(catalogue)
    .flatMap(([namespace, texts]) => Object.keys(texts).map((key) => `${namespace}.${key}`))
    .sort();
}

/** The names in `{name}` and `{name, plural, ...}`, and the tags in `<tag>`. */
function placeholdersOf(text: string): string[] {
  const names = [...text.matchAll(/\{(\w+)(?=[,}])|<(\w+)>/g)].map(
    ([, argument, tag]) => argument ?? tag ?? '',
  );
  return [...new Set(names)].sort();
}

describe('message catalogues', () => {
  it('have the same keys in English and Hindi', () => {
    expect(keysOf(hindi)).toEqual(keysOf(english));
  });

  it('use the same placeholders in both languages', () => {
    const translations: Catalogue = hindi;
    for (const [namespace, texts] of Object.entries(english as Catalogue)) {
      for (const [key, text] of Object.entries(texts)) {
        const translated = translations[namespace]?.[key] ?? '';
        expect(placeholdersOf(translated), `${namespace}.${key}`).toEqual(placeholdersOf(text));
      }
    }
  });

  it('leave nothing empty', () => {
    for (const catalogue of [english, hindi] as Catalogue[]) {
      for (const texts of Object.values(catalogue)) {
        expect(Object.values(texts).filter((text) => text.trim() === '')).toEqual([]);
      }
    }
  });
});
