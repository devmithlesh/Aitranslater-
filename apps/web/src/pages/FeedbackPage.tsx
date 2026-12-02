import { FEEDBACK_STATUSES, type AdminFeedbackItem, type FeedbackCategory, type FeedbackStatus } from '@verba/shared';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Clock3,
  Mail,
  MessageSquareText,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Skeleton, useToast } from '@/components/ui';
import { errorMessage, useAdminFeedbackQuery, useUpdateFeedbackStatusMutation } from '@/store/api';
import { cn } from '@/utils/cn';
import { formatNumber, formatRelative } from '@/utils/format';

type StatusFilter = 'all' | FeedbackStatus;
type CategoryFilter = 'all' | FeedbackCategory;

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  idea: 'Idea',
  bug: 'Something broke',
  other: 'Other',
};

const CATEGORY_TONES: Record<FeedbackCategory, 'brand' | 'danger' | 'neutral'> = {
  idea: 'brand',
  bug: 'danger',
  other: 'neutral',
};

const STATUS_META: Record<FeedbackStatus, { label: string; tone: 'warning' | 'brand' | 'success'; icon: LucideIcon; chip: string }> = {
  open: { label: 'Open', tone: 'warning', icon: CircleDot, chip: 'bg-warning-soft text-warning' },
  in_progress: { label: 'In progress', tone: 'brand', icon: Clock3, chip: 'bg-brand-soft text-brand' },
  resolved: { label: 'Resolved', tone: 'success', icon: CheckCircle2, chip: 'bg-success-soft text-success' },
};

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';

/** Plain-text message, clamped to 4 lines with a toggle when it actually overflows. Never rendered as HTML. */
function FeedbackMessage({ text }: { text: string }) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!expanded) setClamped(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text, expanded]);

  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <div className="min-w-0">
      <p
        ref={ref}
        id={id}
        className={cn('whitespace-pre-wrap break-words text-[14px] leading-6 text-fg', !expanded && 'line-clamp-4')}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((v) => !v)}
          className={cn('mt-1 inline-flex items-center gap-1 rounded-md text-[13px] font-medium text-brand hover:underline', FOCUS_RING)}
        >
          <Chevron size={14} aria-hidden />
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

interface FeedbackCardProps {
  item: AdminFeedbackItem;
  /** The status currently being saved for this card, if any. */
  busyStatus: FeedbackStatus | undefined;
  onChangeStatus: (item: AdminFeedbackItem, status: FeedbackStatus) => void;
}

function FeedbackCard({ item, busyStatus, onChangeStatus }: FeedbackCardProps) {
  const headingId = useId();
  // An older server sends no status: treat it as open.
  const meta = STATUS_META[item.status ?? 'open'];
  const StatusIcon = meta.icon;
  const busy = busyStatus !== undefined;
  const mailto = item.userEmail
    ? `mailto:${item.userEmail}?subject=${encodeURIComponent('Re: your Verba feedback')}`
    : null;

  return (
    <article
      aria-labelledby={headingId}
      className="space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <header className="flex flex-wrap items-center gap-2">
        <Badge tone={CATEGORY_TONES[item.category]}>{CATEGORY_LABELS[item.category]}</Badge>
        <Badge tone={meta.tone}>
          <StatusIcon size={12} aria-hidden />
          {meta.label}
        </Badge>
        <time
          dateTime={item.createdAt}
          title={new Date(item.createdAt).toLocaleString()}
          className="ml-auto whitespace-nowrap text-[12px] text-subtle"
        >
          {formatRelative(item.createdAt)}
        </time>
      </header>

      <div className="min-w-0">
        <p id={headingId} className="break-words text-[13px] font-medium text-fg">
          {item.userName || 'Deleted account'}
        </p>
        {item.userEmail && <p className="break-all text-[12px] text-muted">{item.userEmail}</p>}
      </div>

      <FeedbackMessage text={item.message} />

      <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <div role="group" aria-label="Set status" className="flex flex-wrap gap-1.5">
          {FEEDBACK_STATUSES.map((status) => {
            const active = item.status === status;
            return (
              <Button
                key={status}
                size="sm"
                variant={active ? 'secondary' : 'outline'}
                aria-pressed={active}
                disabled={busy}
                loading={busyStatus === status}
                onClick={() => onChangeStatus(item, status)}
              >
                {STATUS_META[status].label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {mailto && (
            <a
              href={mailto}
              aria-label={`Reply by email to ${item.userEmail}`}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-fg shadow-card transition-colors hover:border-border-strong hover:bg-surface-2',
                FOCUS_RING,
              )}
            >
              <Mail size={14} aria-hidden />
              Reply by email
            </a>
          )}
          {item.status !== 'resolved' && (
            <Button
              size="sm"
              variant="primary"
              icon={CheckCircle2}
              disabled={busy}
              loading={busyStatus === 'resolved'}
              onClick={() => onChangeStatus(item, 'resolved')}
            >
              Mark resolved
            </Button>
          )}
        </div>
      </footer>
    </article>
  );
}

/** Admin only: what people wrote in the extension's feedback form, newest first. */
export default function FeedbackPage() {
  const feedback = useAdminFeedbackQuery();
  const [updateStatus] = useUpdateFeedbackStatusMutation();
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [updating, setUpdating] = useState<Partial<Record<string, FeedbackStatus>>>({});
  const items = feedback.data?.items;

  const counts = useMemo(() => {
    const totals: Record<FeedbackStatus, number> = { open: 0, in_progress: 0, resolved: 0 };
    for (const item of items ?? []) totals[item.status ?? 'open'] += 1;
    return totals;
  }, [items]);

  const visible = useMemo(() => {
    if (!items) return [];
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!needle) return true;
      return (
        item.message.toLowerCase().includes(needle) ||
        (item.userName ?? '').toLowerCase().includes(needle) ||
        (item.userEmail ?? '').toLowerCase().includes(needle)
      );
    });
  }, [items, statusFilter, categoryFilter, query]);

  const filtersActive = statusFilter !== 'all' || categoryFilter !== 'all' || query.trim() !== '';
  const clearFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setQuery('');
  };

  const changeStatus = async (item: AdminFeedbackItem, status: FeedbackStatus) => {
    if (item.status === status || updating[item.id]) return;
    setUpdating((u) => ({ ...u, [item.id]: status }));
    try {
      await updateStatus({ id: item.id, status }).unwrap();
      toast.success(`Marked as ${STATUS_META[status].label}`);
    } catch (err) {
      toast.error('Could not update status', errorMessage(err));
    } finally {
      setUpdating((u) => {
        const next = { ...u };
        delete next[item.id];
        return next;
      });
    }
  };

  let content: ReactNode;
  if (!items) {
    content = feedback.isError ? (
      <Card className="p-5">
        <ErrorState error={feedback.error} onRetry={() => void feedback.refetch()} />
      </Card>
    ) : (
      <div role="status" aria-label="Loading feedback" className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-card">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-4 w-1/4" />
          </div>
        ))}
      </div>
    );
  } else if (items.length === 0) {
    content = (
      <Card>
        <EmptyState
          icon={MessageSquareText}
          title="No feedback yet"
          description="Messages sent from the extension appear here."
        />
      </Card>
    );
  } else {
    content = (
      <>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {FEEDBACK_STATUSES.map((status) => {
            const meta = STATUS_META[status];
            const Icon = meta.icon;
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'flex min-w-0 flex-col items-start gap-2 rounded-2xl border p-3 text-left shadow-card transition-colors sm:p-4',
                  active ? 'border-brand bg-surface ring-2 ring-brand/30' : 'border-border bg-surface hover:border-border-strong',
                  FOCUS_RING,
                )}
              >
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl', meta.chip)}>
                  <Icon size={16} aria-hidden />
                </span>
                <span className="text-[12px] font-medium text-muted">{meta.label}</span>
                <span className="text-2xl font-semibold tabular-nums text-fg">{formatNumber(counts[status])}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3 shadow-card sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
            <Input
              type="search"
              aria-label="Search feedback"
              placeholder="Search messages, names or emails"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className={cn('h-9 rounded-[10px] border border-border bg-surface px-3 text-sm text-fg', FOCUS_RING)}
            >
              <option value="all">All statuses</option>
              {FEEDBACK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_META[status].label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className={cn('h-9 rounded-[10px] border border-border bg-surface px-3 text-sm text-fg', FOCUS_RING)}
            >
              <option value="all">All categories</option>
              {(Object.keys(CATEGORY_LABELS) as FeedbackCategory[]).map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </div>
          {filtersActive && (
            <Button variant="ghost" size="sm" icon={X} onClick={clearFilters} className="sm:ml-1">
              Clear filters
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-fg">Messages</h2>
          <p role="status" className="text-[12px] text-muted">
            Showing {formatNumber(visible.length)} of {formatNumber(items.length)}, newest first
          </p>
        </div>

        {visible.length === 0 ? (
          <Card>
            <EmptyState
              icon={Search}
              title="No feedback matches these filters"
              description="Try a different search, status or category."
              action={
                <Button variant="outline" size="sm" icon={X} onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          </Card>
        ) : (
          <ul className="space-y-3">
            {visible.map((item) => (
              <li key={item.id}>
                <FeedbackCard item={item} busyStatus={updating[item.id]} onChangeStatus={changeStatus} />
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <div className="animate-slide-up space-y-6">
      <PageHeader
        title="Feedback"
        description="What people wrote in the extension's feedback form."
        icon={<MessageSquareText size={20} aria-hidden />}
      />
      {content}
    </div>
  );
}
