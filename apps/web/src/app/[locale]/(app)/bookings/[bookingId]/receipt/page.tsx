import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { PageHeader } from '@/components/ui/page-header';
import { PrintButton } from '@/components/ui/print-button';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { findReceipt } from '@/features/payments/payment-queries';
import { formatMoney } from '@/lib/format/money';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Receipt');
  return { title: t('title') };
}

export default async function ReceiptPage({
  params,
}: {
  readonly params: Promise<{ readonly bookingId: string }>;
}) {
  const { bookingId } = await params;
  await requireRole('client', `/bookings/${bookingId}/receipt`);
  const [receipt, timeZone, t, format] = await Promise.all([
    findReceipt(bookingId),
    getViewerTimeZone(),
    getTranslations('Receipt'),
    getFormatter(),
  ]);
  if (receipt === null) {
    notFound();
  }
  const moment = (at: string): string =>
    format.dateTime(new Date(at), {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone,
    });
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t('title')}
        description={receipt.receiptNumber}
        back={{ href: `/bookings/${bookingId}`, label: t('back') }}
      >
        <PrintButton label={t('print')} />
      </PageHeader>
      <Card>
        <DetailsList>
          <Detail name={t('paidOn')}>{moment(receipt.issuedAt)}</Detail>
          <Detail name={t('service')}>{receipt.serviceTitle}</Detail>
          {receipt.practitionerName === null ? null : (
            <Detail name={t('practitioner')}>{receipt.practitionerName}</Detail>
          )}
          <Detail name={t('sessionOn')}>{moment(receipt.sessionStartsAt)}</Detail>
          <Detail name={t('amount')}>{formatMoney(format, receipt.amountMinor)}</Detail>
          {receipt.taxMinor === 0 ? null : (
            <Detail name={t('tax')}>{formatMoney(format, receipt.taxMinor)}</Detail>
          )}
          {receipt.refundStatus === null ? null : (
            <Detail name={t('refund')}>
              {t(`refund_${receipt.refundStatus}`, {
                amount: formatMoney(format, receipt.refundMinor),
              })}
            </Detail>
          )}
          <Detail name={t('reference')}>{receipt.paymentReference}</Detail>
        </DetailsList>
        <p className="mt-5 text-sm text-muted-foreground">{t('notTaxInvoice')}</p>
      </Card>
    </div>
  );
}
