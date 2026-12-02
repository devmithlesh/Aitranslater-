import { Activity, CalendarDays, Download, Gauge, Languages, Server, Trophy, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AdminUsageResponse, DailyPoint, UserView } from '@verba/shared';
import { shortDay, TrendChart, type ChartPoint } from '@/components/charts/TrendChart';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, SegmentedControl, Skeleton } from '@/components/ui';
import { useAdminUsageQuery, useUsersQuery } from '@/store/api';
import { formatNumber } from '@/utils/format';

/** The parts of an RTK Query result this page reads (structural, so the hook results fit). */
interface QueryState<T> {
  data?: T;
  isError: boolean;
  error?: unknown;
  refetch: () => unknown;
}
type AdminUsageQuery = QueryState<AdminUsageResponse>;
type UsersQuery = QueryState<UserView[]>;
type RangeValue = '7' | '14';

const TOP_USER_LIMIT = 10;
const RANGE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '14', label: 'Last 14 days' },
] as const satisfies readonly { value: RangeValue; label: string }[];

// ── CSV export ──────────────────────────────────────────────────────

/** Quotes a cell when needed. Text starting with = + - @ is prefixed so spreadsheets do not run it as a formula. */
function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(days: readonly DailyPoint[], users: readonly UserView[]): string {
  const rows: string[] = ['day,translations'];
  for (const d of days) rows.push([csvCell(d.day), csvCell(d.value)].join(','));
  rows.push('', 'name,email,today,this month,all time');
  const byAllTime = [...users].sort((a, b) => b.totalUsed - a.totalUsed);
  for (const u of byAllTime) {
    rows.push([csvCell(u.name), csvCell(u.email), csvCell(u.usedToday), csvCell(u.usedThisMonth), csvCell(u.totalUsed)].join(','));
  }
  return rows.join('\r\n');
}

function localDateStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function downloadCsv(content: string) {
  // The BOM lets Excel read non-ASCII names as UTF-8.
  const blob = new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `verba-usage-${localDateStamp()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

// ── Building blocks ─────────────────────────────────────────────────

function MetricCard({
  label,
  icon: Icon,
  value,
  hint,
  hasError,
  error,
  onRetry,
}: {
  label: string;
  icon: LucideIcon;
  value?: string;
  hint?: string;
  hasError: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  let body: ReactNode;
  if (hasError) {
    body = <ErrorState compact error={error} onRetry={onRetry} />;
  } else if (value === undefined) {
    body = (
      <div aria-busy aria-label={`Loading ${label}`}>
        <Skeleton className="h-7 w-1/2" />
      </div>
    );
  } else {
    body = (
      <>
        <p className="break-words text-[24px] font-semibold tabular-nums tracking-tight text-fg">{value}</p>
        {hint && <p className="mt-0.5 break-words text-[12px] text-muted">{hint}</p>}
      </>
    );
  }

  return (
    <Card className="min-w-0 p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Icon size={16} strokeWidth={1.9} aria-hidden />
        </span>
        <p className="min-w-0 text-[12.5px] font-medium text-subtle">{label}</p>
      </div>
      <div className="mt-3">{body}</div>
    </Card>
  );
}

function StatCards({ usage, users }: { usage: AdminUsageQuery; users: UsersQuery }) {
  const data = usage.data;
  const totalAllTime = users.data ? users.data.reduce((sum, u) => sum + u.totalUsed, 0) : undefined;
  const avgPerUser = data ? data.translations.thisMonth / Math.max(1, data.totalUsers) : undefined;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <MetricCard
        label="Total translations"
        icon={Languages}
        value={totalAllTime === undefined ? undefined : formatNumber(totalAllTime)}
        hasError={!users.data && users.isError}
        error={users.error}
        onRetry={() => void users.refetch()}
      />
      <MetricCard
        label="Translations today"
        icon={Activity}
        value={data ? formatNumber(data.translations.today) : undefined}
        hasError={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
      />
      <MetricCard
        label="Translations this month"
        icon={CalendarDays}
        value={data ? formatNumber(data.translations.thisMonth) : undefined}
        hasError={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
      />
      <MetricCard
        label="Active users"
        icon={Users}
        value={data ? `${formatNumber(data.activeUsersToday)} of ${formatNumber(data.totalUsers)}` : undefined}
        hint={data ? 'Used the app today' : undefined}
        hasError={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
      />
      <MetricCard
        label="Avg per user this month"
        icon={Gauge}
        value={
          avgPerUser === undefined
            ? undefined
            : avgPerUser.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
        }
        hint={data ? `${formatNumber(data.totalUsers)} users` : undefined}
        hasError={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
      />
    </div>
  );
}

function DailyChartCard({ usage, days }: { usage: AdminUsageQuery; days: number }) {
  const data = usage.data;
  const title = `Translations per day, last ${days} days`;

  let body: ReactNode;
  if (!data) {
    body = usage.isError ? (
      <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />
    ) : (
      <div aria-busy aria-label="Loading daily translations">
        <Skeleton className="h-[220px] w-full rounded-xl" />
      </div>
    );
  } else {
    const range = data.translations.daily.slice(-days);
    const points: ChartPoint[] = range.map((d) => ({ label: shortDay(d.day), value: d.value }));
    const total = range.reduce((sum, d) => sum + d.value, 0);
    body = (
      <>
        <TrendChart kind="bar" unit="translations" title={title} data={points} />
        <p className="mt-3 text-[13px] text-muted">
          <span className="font-semibold tabular-nums text-fg">{formatNumber(total)}</span> translations in the last {days} days
        </p>
      </>
    );
  }

  return (
    <Card className="min-w-0 lg:col-span-2">
      <CardHeader title="Daily translations" description="All accounts, per day." />
      <div className="p-5">{body}</div>
    </Card>
  );
}

function ProvidersCard({ usage }: { usage: AdminUsageQuery }) {
  const providers = usage.data?.providers;

  let body: ReactNode;
  if (!providers) {
    body = usage.isError ? (
      <ErrorState compact error={usage.error} onRetry={() => void usage.refetch()} />
    ) : (
      <div className="space-y-3" aria-busy aria-label="Loading AI providers">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  } else if (providers.length === 0) {
    body = <EmptyState icon={Server} title="No providers in use" description="Ready or recently used providers show here." />;
  } else {
    body = (
      <ul className="divide-y divide-border">
        {providers.map((p) => {
          const quota = p.dailyQuota;
          const share = quota && quota > 0 ? Math.min(100, (p.usage.requestsToday / quota) * 100) : null;
          return (
            <li key={p.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium text-fg">{p.name}</p>
                  <p className="break-words text-[12px] text-muted">
                    {p.kind === 'llm' ? 'AI model' : 'Translation'}
                    {p.model ? ` · ${p.model}` : ''}
                  </p>
                </div>
                <Badge tone={p.ready ? 'success' : 'neutral'} dot>
                  {p.ready ? 'Ready' : 'Not ready'}
                </Badge>
              </div>
              <p className="mt-2 text-[12.5px] text-subtle tabular-nums">
                <span className="font-semibold text-fg">{formatNumber(p.usage.requestsToday)}</span> requests today
                {quota !== null && <> of {formatNumber(quota)}</>}
              </p>
              {share !== null && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label={`${p.name} daily quota`} aria-valuemin={0} aria-valuemax={quota ?? 0} aria-valuenow={p.usage.requestsToday}>
                  <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${share}%` }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Card className="min-w-0">
      <CardHeader title="AI providers" description="Shared provider keys." />
      <div className="p-5">{body}</div>
    </Card>
  );
}

function TopUsersCard({ users }: { users: UsersQuery }) {
  const list = users.data;

  let body: ReactNode;
  if (!list) {
    body = users.isError ? (
      <div className="p-5">
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      </div>
    ) : (
      <div className="space-y-3 p-5" aria-busy aria-label="Loading top users">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    );
  } else {
    const ranked = list
      .filter((u) => u.usedThisMonth > 0)
      .sort((a, b) => b.usedThisMonth - a.usedThisMonth || b.usedToday - a.usedToday)
      .slice(0, TOP_USER_LIMIT);

    body =
      ranked.length === 0 ? (
        <EmptyState icon={Trophy} title="No translations this month yet" />
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-[12px] text-subtle">
                  <th scope="col" className="w-14 px-5 py-2.5 font-medium">#</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">User</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Today</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">This month</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">All time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ranked.map((u, index) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 tabular-nums text-muted">{index + 1}</td>
                    <td className="min-w-0 px-3 py-3">
                      <p className="break-words font-medium text-fg">{u.name}</p>
                      <p className="break-all text-[12px] text-muted">{u.email}</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-fg">{formatNumber(u.usedToday)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-fg">{formatNumber(u.usedThisMonth)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-fg">{formatNumber(u.totalUsed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: stacked rows */}
          <ol className="divide-y divide-border md:hidden">
            {ranked.map((u, index) => (
              <li key={u.id} className="flex gap-3 px-5 py-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-[12px] font-semibold tabular-nums text-brand">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-fg">{u.name}</p>
                  <p className="break-all text-[12px] text-muted">{u.email}</p>
                  <dl className="mt-2.5 grid grid-cols-3 gap-2 text-[12px]">
                    <div>
                      <dt className="text-subtle">Today</dt>
                      <dd className="font-semibold tabular-nums text-fg">{formatNumber(u.usedToday)}</dd>
                    </div>
                    <div>
                      <dt className="text-subtle">This month</dt>
                      <dd className="font-semibold tabular-nums text-fg">{formatNumber(u.usedThisMonth)}</dd>
                    </div>
                    <div>
                      <dt className="text-subtle">All time</dt>
                      <dd className="font-semibold tabular-nums text-fg">{formatNumber(u.totalUsed)}</dd>
                    </div>
                  </dl>
                </div>
              </li>
            ))}
          </ol>
        </>
      );
  }

  return (
    <Card className="min-w-0">
      <CardHeader title="Top users" description={`Most translations this month, top ${TOP_USER_LIMIT}.`} icon={<Users size={16} aria-hidden />} />
      {body}
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────────

export default function UsagePage() {
  const usage = useAdminUsageQuery();
  const users = useUsersQuery();
  const [range, setRange] = useState<RangeValue>('14');
  const days = Number(range);

  const canExport = usage.data !== undefined && users.data !== undefined;

  function handleExport() {
    if (!usage.data || !users.data) return;
    const rangeDays = usage.data.translations.daily.slice(-days);
    downloadCsv(buildCsv(rangeDays, users.data));
  }

  return (
    <div className="animate-slide-up space-y-6">
      <PageHeader
        title="API Usage"
        description="How much Verba is being used, and by whom."
        icon={<Activity size={20} aria-hidden />}
        actions={
          <Button variant="outline" size="sm" icon={Download} onClick={handleExport} disabled={!canExport}>
            Export CSV
          </Button>
        }
      />

      <StatCards usage={usage} users={users} />

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl options={RANGE_OPTIONS} value={range} onChange={setRange} ariaLabel="Chart range" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DailyChartCard usage={usage} days={days} />
        <ProvidersCard usage={usage} />
      </div>

      <TopUsersCard users={users} />
    </div>
  );
}
