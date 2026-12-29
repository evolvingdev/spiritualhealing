'use client';

import { useId, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/class-names';

export interface SliderProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  readonly defaultValue: number;
  /** What the two ends mean, such as "Low" and "High". */
  readonly lowLabel: string;
  readonly highLabel: string;
}

/** The browser's own slider: works by touch, mouse and arrow keys. The number is always shown. */
export function Slider({ defaultValue, lowLabel, highLabel, className, ...props }: SliderProps) {
  const [value, setValue] = useState(defaultValue);
  const scaleId = useId();
  const describedBy = [props['aria-describedby'], scaleId].filter((id) => id !== undefined);
  return (
    <div>
      <div className="flex items-center gap-4">
        <input
          type="range"
          value={value}
          onChange={(event) => {
            setValue(event.target.valueAsNumber);
          }}
          className={cn('h-11 min-w-0 flex-1 cursor-pointer accent-brand-from', className)}
          {...props}
          aria-describedby={describedBy.join(' ')}
        />
        <output
          htmlFor={props.id}
          className="w-12 shrink-0 text-end text-lg font-semibold tabular-nums"
        >
          {value}
        </output>
      </div>
      <p id={scaleId} className="sr-only">
        {`${String(props.min)}: ${lowLabel}. ${String(props.max)}: ${highLabel}.`}
      </p>
      <div aria-hidden="true" className="me-16 flex justify-between text-xs text-muted-foreground">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
}
