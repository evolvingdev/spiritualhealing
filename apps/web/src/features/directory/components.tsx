import type { PractitionerListResponse } from '@spiritualhealing/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/class-names';
import { languageNamer } from '@/lib/format/languages';

type Summary = PractitionerListResponse['items'][number];

/** First letters of the first and last names. Whole characters, so Indic letters stay intact. */
function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return picked
    .map((word) => [...segmenter.segment(word ?? '')][0]?.segment ?? '')
    .join('')
    .toUpperCase();
}

/** Stands in for a photo. Decorative: the name is always beside it. */
export function Initials({
  name,
  className,
}: {
  readonly name: string;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-14 shrink-0 items-center justify-center rounded-full bg-linear-to-r from-brand-from to-brand-to text-lg font-semibold text-brand-foreground',
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

export function Languages({ codes }: { readonly codes: Summary['languages'] }) {
  const t = useTranslations('Directory');
  const nameOf = languageNamer(useLocale());
  return <>{t('speaks', { languages: codes.map(nameOf).join(', ') })}</>;
}

export function Specialities({ items }: { readonly items: readonly string[] }) {
  const t = useTranslations('Directory');
  return items.length === 0 ? null : (
    <ul aria-label={t('specialities')} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="rounded-full bg-muted px-3 py-1 text-sm break-words">
          {item}
        </li>
      ))}
    </ul>
  );
}

export function PractitionerCard({ practitioner }: { readonly practitioner: Summary }) {
  const { slug, displayName, headline, languages, specialities } = practitioner;
  return (
    <article className="relative h-full space-y-4 rounded-card bg-surface p-6 shadow-card hover:bg-muted">
      <div className="flex gap-4">
        <Initials name={displayName} />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold break-words">
            {/* The link covers the whole card, but is read as just the name. */}
            <Link href={`/practitioners/${slug}`} className="after:absolute after:inset-0">
              {displayName}
            </Link>
          </h2>
          <p className="mt-1 break-words text-muted-foreground">{headline}</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        <Languages codes={languages} />
      </p>
      <Specialities items={specialities} />
    </article>
  );
}
