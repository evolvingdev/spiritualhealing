'use client';

import { Printer } from 'lucide-react';
import { Button } from './button';

export function PrintButton({ label }: { readonly label: string }) {
  return (
    <Button
      variant="secondary"
      className="print:hidden"
      onClick={() => {
        window.print();
      }}
    >
      <Printer aria-hidden="true" className="size-4" />
      {label}
    </Button>
  );
}
