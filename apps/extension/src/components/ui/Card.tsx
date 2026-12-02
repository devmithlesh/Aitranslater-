import type { HTMLAttributes } from 'react';
import { cn } from './cn';

type Tone = 'default' | 'muted' | 'brand';

const tones: Record<Tone, string> = {
  default: 'border-border bg-surface shadow-card',
  muted: 'border-border bg-surface-2',
  brand: 'border-brand/30 bg-brand-soft',
};

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: Tone;
  /** Inner spacing. Default "md" (16px); "sm" is 12px for dense popup cards. */
  padding?: 'none' | 'sm' | 'md';
}

/** The one rounded container used across the popup, side panel and settings. */
export function Card({ tone = 'default', padding = 'md', className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border',
        tones[tone],
        padding === 'sm' ? 'p-3' : padding === 'md' ? 'p-4' : '',
        className,
      )}
      {...rest}
    />
  );
}
