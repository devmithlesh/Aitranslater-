import type { AdminFeedbackItem, AdminUsageResponse, UserView } from '@verba/shared';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Languages,
  MessageSquareText,
  UserPlus,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TrendChart, shortDay } from '@/components/charts/TrendChart';
import { Badge, Card, CardHeader, EmptyState, ErrorState, SegmentedControl, Skeleton } from '@/components/ui';
import { useMe } from '@/features/credits/useMe';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAdminFeedbackQuery, useAdminUsageQuery, useUsersQuery } from '@/store/api';
import { formatNumber, formatRelative } from '@/utils/format';

const TOP_USER_LIMIT = 5;
const ACTIVITY_LIMIT = 6;
const FEEDBACK_TITLE_LENGTH = 60;

/* ───────────────────────── helpers ───────────────────────── */

/**
 * Yesterday against the day before: both are finished days, so the change is fair. (Today is still
 * running, and comparing it with a whole day would look like a drop every morning.) Null when not shown.
 */
function dayOverDayChange(daily: AdminUsageResponse['translations']['daily']): number | null {
  if (daily.length < 3) return null;
  const before = daily[daily.length - 3]?.value ?? 0;
  const yesterday = daily[daily.length - 2]?.value ?? 0;
  if (before === 0) return null;
  return Math.round(((yesterday - before) / before) * 100);
}

function firstName(name: string | undefined): string {
  return name?.trim().split(/\s+/)[0] || 'Admin';
}

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
}

interface ActivityItem {
  id: string;
  time: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
}

/** Merges sign-ups, last-use times and feedback into one newest-first list. */
function buildActivity(users: readonly UserView[], feedback: readonly AdminFeedbackItem[]): ActivityItem[] {
  const items: ActivityItem[] = [];
  for (const u of users) {
    items.push({ id: `new-${u.id}`, time: u.createdAt, icon: UserPlus, title: `New user: ${u.name}`, subtitle: u.email });
    if (u.lastUsedAt) {
      items.push({ id: `use-${u.id}`, time: u.lastUsedAt, icon: Activity, title: `${u.name} used Verba`, subtitle: u.email });
    }
  }
  for (const f of feedback) {
    items.push({
      id: `fb-${f.id}`,
      time: f.createdAt,
      icon: MessageSquareText,
      title: `Feedback: ${clip(f.message, FEEDBACK_TITLE_LENGTH)}`,
      subtitle: f.userName ?? 'Anonymous',
    });
  }
  return items
    .filter((i) => !Number.isNaN(Date.parse(i.time)))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
    .slice(0, ACTIVITY_LIMIT);
}

/* ───────────────────────── stat cards ───────────────────────── */

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  /** The value, when the query has data. */
  value?: ReactNode;
  loading: boolean;
  failed: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Small element at the top-right, e.g. a change badge. */
  badge?: ReactNode;
  /** Rendered under the value, e.g. a progress bar. */
  below?: ReactNode;
}

function StatCard({ icon: Icon, label, value, loading, failed, error, onRetry, badge, below }: StatCardProps) {
  let body: ReactNode;
  if (failed) {
    body = <ErrorState compact error={error} onRetry={onRetry} className="mt-3 p-3" />;
  } else if (loading || value === undefined) {
    body = <Skeleton className="mt-3 h-7 w-24" />;
  } else {
    body = (
      <>
        <p className="mt-3 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-fg">{value}</p>
        {below}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Icon size={20} strokeWidth={1.9} aria-hidden />
        </div>
        {badge}
      </div>
      <p className="mt-4 text-[13px] text-muted">{label}</p>
      {body}
    </div>
  );
}

function StatsRow() {
  const usage = useAdminUsageQuery();
  const users = useUsersQuery();
  const data = usage.data;
  const userList = users.data;

  const totalUsed = userList ? userList.reduce((sum, u) => sum + u.totalUsed, 0) : undefined;
  const totalUsers = data?.totalUsers ?? 0;
  const activeToday = data?.activeUsersToday ?? 0;
  const share = totalUsers > 0 ? Math.min(100, Math.round((activeToday / totalUsers) * 100)) : 0;
  const change = data ? dayOverDayChange(data.translations.daily) : null;

  return (
    <section aria-label="Key numbers" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        icon={Languages}
        label="Translations today"
        loading={!data && !usage.isError}
        failed={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
        value={data ? formatNumber(data.translations.today) : undefined}
        badge={
          change !== null && (
            <Badge tone={change >= 0 ? 'success' : 'danger'} aria-label={`Yesterday: ${change}% compared with the day before`}
              title="Yesterday compared with the day before">
              {change > 0 ? `+${change}%` : `${change}%`}
            </Badge>
          )
        }
      />
      <StatCard
        icon={CalendarDays}
        label="Translations this month"
        loading={!data && !usage.isError}
        failed={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
        value={data ? formatNumber(data.translations.thisMonth) : undefined}
      />
      <StatCard
        icon={Users}
        label="Active users today"
        loading={!data && !usage.isError}
        failed={!data && usage.isError}
        error={usage.error}
        onRetry={() => void usage.refetch()}
        value={data ? `${formatNumber(activeToday)} of ${formatNumber(totalUsers)}` : undefined}
        below={
          <div
            role="progressbar"
            aria-label="Share of users active today"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={share}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"
          >
            <div className="h-full rounded-full bg-brand-gradient transition-[width] duration-500" style={{ width: `${share}%` }} />
          </div>
        }
      />
      <StatCard
        icon={Zap}
        label="Total translations"
        loading={totalUsed === undefined && !users.isError}
        failed={totalUsed === undefined && users.isError}
        error={users.error}
        onRetry={() => void users.refetch()}
        value={totalUsed !== undefined ? formatNumber(totalUsed) : undefined}
      />
    </section>
  );
}

/* ───────────────────────── usage trend ───────────────────────── */

type TrendRange = '7' | '14';

function UsageTrendCard() {
  const usage = useAdminUsageQuery();
  const [range, setRange] = useState<TrendRange>('7');
  const daily = usage.data?.translations.daily ?? [];
  const points = daily.slice(-Number(range)).map((p) => ({ label: shortDay(p.day), value: p.value }));

  let body: ReactNode;
  if (!usage.data) {
    body = usage.isError ? (
      <div className="p-5">
        <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />
      </div>
    ) : (
      <div className="p-5" aria-busy aria-label="Loading usage trend">
        <Skeleton className="h-[220px] w-full" />
      </div>
    );
  } else {
    body = (
      <div className="p-5">
        <TrendChart kind="line" unit="translations" title={`Translations per day, last ${range} days`} data={points} />
      </div>
    );
  }

  return (
    <Card className="flex min-w-0 flex-col lg:col-span-2">
      <CardHeader
        title="Usage trend"
        description="Translations per day"
        actions={
          <SegmentedControl<TrendRange>
            size="sm"
            ariaLabel="Trend range"
            value={range}
            onChange={setRange}
            options={[
              { value: '7', label: 'Last 7 days' },
              { value: '14', label: 'Last 14 days' },
            ]}
          />
        }
      />
      {body}
    </Card>
  );
}

/* ───────────────────────── recent activity ───────────────────────── */

function RecentActivityCard() {
  const users = useUsersQuery();
  const feedback = useAdminFeedbackQuery();
  const userList = users.data;
  const feedbackItems = feedback.data?.items;

  const waiting = (!userList && !users.isError) || (!feedbackItems && !feedback.isError);
  const bothFailed = users.isError && feedback.isError && !userList && !feedbackItems;
  const feedbackCount = feedbackItems?.length ?? 0;

  let body: ReactNode;
  if (waiting) {
    body = (
      <div className="space-y-4 p-5" aria-busy aria-label="Loading recent activity">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (bothFailed) {
    body = (
      <div className="p-5">
        <ErrorState
          error={users.error ?? feedback.error}
          onRetry={() => {
            void users.refetch();
            void feedback.refetch();
          }}
        />
      </div>
    );
  } else {
    const items = buildActivity(userList ?? [], feedbackItems ?? []);
    body = (
      <>
        {items.length === 0 ? (
          <EmptyState icon={Activity} title="No activity yet" description="Sign-ups, usage and feedback will show up here." />
        ) : (
          <ul className="divide-y divide-border px-5">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                    <Icon size={16} strokeWidth={2} aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] text-fg">{item.title}</p>
                    <p className="truncate text-[12px] text-muted">{item.subtitle}</p>
                  </div>
                  <time dateTime={item.time} className="shrink-0 text-[12px] text-subtle">
                    {formatRelative(item.time)}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
        {(users.isError || feedback.isError) && !bothFailed && (
          <div className="px-5 pb-5 pt-2">
            <ErrorState
              compact
              error={users.isError ? users.error : feedback.error}
              onRetry={() => (users.isError ? void users.refetch() : void feedback.refetch())}
            />
          </div>
        )}
      </>
    );
  }

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader
        title="Recent activity"
        description="Sign-ups, usage and feedback"
        actions={
          feedbackCount > 0 ? (
            <Link
              to="/feedback"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-brand hover:bg-brand-soft"
            >
              View all
              <ArrowRight size={14} aria-hidden />
            </Link>
          ) : undefined
        }
      />
      {body}
    </Card>
  );
}

/* ───────────────────────── top users ───────────────────────── */

function TopUsersCard() {
  const users = useUsersQuery();
  const list = users.data;

  let body: ReactNode;
  if (!list) {
    body = users.isError ? (
      <div className="p-5">
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      </div>
    ) : (
      <div className="space-y-4 p-5" aria-busy aria-label="Loading top users">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  } else {
    const ranked = list
      .filter((u) => u.usedThisMonth > 0)
      .sort((a, b) => b.usedThisMonth - a.usedThisMonth)
      .slice(0, TOP_USER_LIMIT);

    body =
      ranked.length === 0 ? (
        <EmptyState icon={Users} title="No translations this month" />
      ) : (
        <ul className="divide-y divide-border px-5">
          {ranked.map((u) => (
            <li key={u.id} className="flex items-center gap-3 py-3">
              <div
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[13px] font-semibold text-brand"
              >
                {initial(u.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium text-fg">{u.name}</p>
                <p className="truncate text-[12px] text-muted">{u.email}</p>
              </div>
              <p className="shrink-0 text-right">
                <span className="block text-[14px] font-semibold tabular-nums text-fg">{formatNumber(u.usedThisMonth)}</span>
                <span className="text-[11.5px] text-subtle">this month</span>
              </p>
            </li>
          ))}
        </ul>
      );
  }

  return (
    <Card className="flex min-w-0 flex-col lg:col-span-2">
      <CardHeader
        title="Top users"
        description="Most translations this month"
        actions={
          <Link
            to="/users"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-brand hover:bg-brand-soft"
          >
            Manage users
            <ArrowRight size={14} aria-hidden />
          </Link>
        }
      />
      {body}
    </Card>
  );
}

/* ───────────────────────── quick actions ───────────────────────── */

const QUICK_ACTIONS: readonly { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/translate', label: 'Open translator', icon: Languages },
  { to: '/users', label: 'Add user', icon: UserPlus },
  { to: '/feedback', label: 'View feedback', icon: MessageSquareText },
  { to: '/usage', label: 'API usage', icon: BarChart3 },
];

function QuickActionsCard() {
  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader title="Quick actions" description="Jump to a common task" />
      <nav aria-label="Quick actions" className="grid gap-2.5 p-5 sm:grid-cols-2 lg:grid-cols-1">
        {QUICK_ACTIONS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group flex items-center gap-3 rounded-xl border border-border bg-surface p-3.5 transition-colors duration-150 hover:border-border-strong hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Icon size={17} strokeWidth={2} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-fg">{label}</span>
            <ArrowRight size={15} className="shrink-0 text-subtle transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
          </Link>
        ))}
      </nav>
    </Card>
  );
}

/* ───────────────────────── page ───────────────────────── */

export default function DashboardPage() {
  usePageTitle('Dashboard');
  const { me } = useMe();

  return (
    <div className="animate-slide-up space-y-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          Welcome back, {firstName(me?.name)}
        </h1>
        <p className="text-[14px] text-muted">Translate, manage users, monitor usage and stay updated.</p>
      </header>

      <StatsRow />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <UsageTrendCard />
        <RecentActivityCard />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <TopUsersCard />
        <QuickActionsCard />
      </div>
    </div>
  );
}
