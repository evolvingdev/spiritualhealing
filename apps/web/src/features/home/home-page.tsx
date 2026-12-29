import {
  CalendarCheck,
  Check,
  ChevronDown,
  Flower2,
  NotebookPen,
  ShieldCheck,
  Smile,
  UserRoundSearch,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/text-link';
import { Link } from '@/i18n/navigation';
import { Rings } from './rings';

const STEPS = [
  { icon: UserRoundSearch, title: 'stepChoose', text: 'stepChooseText' },
  { icon: Wallet, title: 'stepPay', text: 'stepPayText' },
  { icon: Video, title: 'stepMeet', text: 'stepMeetText' },
] as const;

const TOOLS = [
  { icon: NotebookPen, title: 'toolJournal', text: 'toolJournalText' },
  { icon: Smile, title: 'toolMood', text: 'toolMoodText' },
  { icon: Flower2, title: 'toolPractices', text: 'toolPracticesText' },
] as const;

const PRICE_POINTS = ['pricesUpfront', 'pricesCancel', 'pricesTheyCancel', 'pricesMove'] as const;
const PRIVACY_POINTS = [
  'privacyEncrypted',
  'privacyIntake',
  'privacyConsent',
  'privacyControl',
] as const;
const QUESTIONS = [
  { question: 'faqMedical', answer: 'faqMedicalAnswer' },
  { question: 'faqNeed', answer: 'faqNeedAnswer' },
  { question: 'faqLanguage', answer: 'faqLanguageAnswer' },
] as const;

/** The public home page. Every claim here must stay true of the product (docs/content-review.md). */
export function HomePage() {
  const t = useTranslations('Home');
  return (
    <>
      <section className="bg-linear-to-br from-backdrop-from to-backdrop-to">
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-14 md:grid-cols-[3fr_2fr] md:py-20">
          <div>
            <h1 className="text-4xl leading-tight font-bold text-balance sm:text-5xl sm:leading-tight">
              {t('heroTitle')}
            </h1>
            <p className="mt-5 max-w-prose text-lg leading-8 text-muted-foreground">
              {t('heroText')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild className="px-6">
                <Link href="/practitioners">{t('findPractitioner')}</Link>
              </Button>
              <Button asChild variant="secondary" className="px-6">
                <Link href="/sign-up">{t('createAccount')}</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">{t('adultsOnly')}</p>
          </div>
          <Rings className="mx-auto hidden w-full max-w-80 md:block" />
        </div>
      </section>

      <Section id="how" title={t('howTitle')}>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon, title, text }) => (
            <li key={title} className="h-full">
              <Feature icon={icon} title={t(title)} text={t(text)} />
            </li>
          ))}
        </ol>
      </Section>

      <Section id="tools" title={t('toolsTitle')} description={t('toolsText')}>
        <ul className="grid gap-4 md:grid-cols-3">
          {TOOLS.map(({ icon, title, text }) => (
            <li key={title} className="h-full">
              <Feature icon={icon} title={t(title)} text={t(text)} />
            </li>
          ))}
        </ul>
      </Section>

      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-6 md:grid-cols-2">
        <Points icon={CalendarCheck} id="prices" title={t('pricesTitle')}>
          {PRICE_POINTS.map((point) => (
            <Point key={point}>{t(point)}</Point>
          ))}
        </Points>
        <Points
          icon={ShieldCheck}
          id="privacy"
          title={t('privacyTitle')}
          footer={
            <TextLink href="/legal/privacy" className="inline-flex min-h-touch items-center">
              {t('privacyLink')}
            </TextLink>
          }
        >
          {PRIVACY_POINTS.map((point) => (
            <Point key={point}>{t(point)}</Point>
          ))}
        </Points>
      </div>

      <Section id="questions" title={t('faqTitle')}>
        <div className="divide-y divide-border rounded-card bg-surface shadow-card">
          {QUESTIONS.map(({ question, answer }) => (
            <details key={question} className="group px-6">
              <summary className="flex min-h-touch cursor-pointer items-center justify-between gap-4 py-4 font-medium">
                {t(question)}
                <ChevronDown
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="max-w-prose pb-5 leading-7 text-muted-foreground">{t(answer)}</p>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}

interface SectionProps {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

function Section({ id, title, description, children }: SectionProps) {
  return (
    <section aria-labelledby={id} className="mx-auto max-w-5xl px-4 py-10">
      <h2 id={id} className="text-2xl font-bold sm:text-3xl">
        {title}
      </h2>
      {description === undefined ? null : (
        <p className="mt-2 max-w-prose text-muted-foreground">{description}</p>
      )}
      <div className="mt-6">{children}</div>
    </section>
  );
}

interface FeatureProps {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly text: string;
}

function Feature({ icon: Icon, title, text }: FeatureProps) {
  return (
    <div className="h-full rounded-card bg-surface p-6 shadow-card">
      <IconBadge icon={Icon} />
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-2 leading-7 text-muted-foreground">{text}</p>
    </div>
  );
}

interface PointsProps {
  readonly icon: LucideIcon;
  readonly id: string;
  readonly title: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

function Points({ icon: Icon, id, title, children, footer }: PointsProps) {
  return (
    <Card aria-labelledby={id}>
      <IconBadge icon={Icon} />
      <h2 id={id} className="mt-4 text-2xl font-bold">
        {title}
      </h2>
      <ul className="mt-4 space-y-3">{children}</ul>
      {footer === undefined ? null : <div className="mt-4">{footer}</div>}
    </Card>
  );
}

function Point({ children }: { readonly children: ReactNode }) {
  return (
    <li className="flex gap-3 leading-7">
      <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-link" />
      <span>{children}</span>
    </li>
  );
}

function IconBadge({ icon: Icon }: { readonly icon: LucideIcon }) {
  return (
    <span className="inline-flex size-11 items-center justify-center rounded-full bg-info-surface text-link">
      <Icon aria-hidden="true" className="size-5" />
    </span>
  );
}
