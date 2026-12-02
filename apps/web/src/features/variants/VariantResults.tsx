import {
  getLanguage,
  languageName,
  REWRITE_STYLE_CATALOG,
  type RewriteStyle,
  type TranslateVariantsResponse,
  type TranslationVariant,
} from '@verba/shared';
import { Lightbulb } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { Badge, Icon } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface VariantResultsProps {
  result: TranslateVariantsResponse;
  /** Language the result was requested in (not the dropdown's current value). */
  targetLang: string;
  /** Selected tone; the page owns it so the output header can copy and read the shown text. */
  selected: RewriteStyle | null;
  onSelect: (style: RewriteStyle) => void;
}

function styleEntry(style: RewriteStyle) {
  return REWRITE_STYLE_CATALOG.find((e) => e.id === style);
}

/** The variant shown for a tone; falls back to the first one when the tone is missing. */
export function activeVariantOf(result: TranslateVariantsResponse, selected: RewriteStyle | null): TranslationVariant | undefined {
  return result.variants.find((v) => v.style === selected) ?? result.variants[0];
}

/** Tone pills plus the selected translation. Laid out to sit inside the page's output card. */
export function VariantResults({ result, targetLang, selected, onSelect }: VariantResultsProps) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { variants } = result;
  const active = activeVariantOf(result, selected);
  const index = Math.max(0, variants.findIndex((v) => v.style === active?.style));
  const dir = getLanguage(targetLang)?.rtl ? 'rtl' : 'ltr';

  if (!active) {
    return <p className="text-[13.5px] text-muted">The AI returned no translations. Try again.</p>;
  }

  const select = (i: number) => {
    const next = (i + variants.length) % variants.length;
    onSelect(variants[next].style);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: variants.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      select(moves[event.key]);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Translation tones" onKeyDown={onKeyDown} className="flex flex-wrap gap-2">
        {variants.map((v, i) => {
          const entry = styleEntry(v.style);
          const isActive = i === index;
          return (
            <button
              key={v.style}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`variant-tab-${v.style}`}
              aria-selected={isActive}
              aria-controls="variant-panel"
              tabIndex={isActive ? 0 : -1}
              onClick={() => onSelect(v.style)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors',
                isActive
                  ? 'border-brand/30 bg-brand-soft text-brand'
                  : 'border-border bg-surface text-muted hover:border-border-strong hover:text-fg',
              )}
            >
              <Icon name={entry?.icon ?? 'Sparkles'} size={14} strokeWidth={2} />
              {entry?.label ?? v.style}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="variant-panel" aria-labelledby={`variant-tab-${active.style}`} className="min-h-[9rem]">
        <p lang={targetLang} dir={dir} className="select-text whitespace-pre-line break-words text-[15px] leading-7 text-fg">
          {active.text}
        </p>
        <p className="mt-3 text-[12.5px] tabular-nums text-subtle">
          {index + 1} of {variants.length}
        </p>
      </div>

      <div className="rounded-xl bg-surface-2 p-4">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <Lightbulb size={14} strokeWidth={2} aria-hidden className="text-brand" />
          <span className="text-[12.5px] font-semibold text-muted">What it means</span>
          {result.detectedSourceLang && (
            <Badge tone="brand" className="ml-auto">
              {languageName(result.detectedSourceLang)}
              {result.romanized && ' · romanized'}
            </Badge>
          )}
        </div>
        <p lang={targetLang} dir={dir} className="select-text break-words text-[13.5px] leading-6 text-muted">
          {result.meaning}
        </p>
      </div>
    </div>
  );
}
