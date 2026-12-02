import type { UserView } from '@verba/shared';
import type { SegmentedOption } from '@/components/ui/Form';

export type UserFilter = 'all' | 'admins' | 'users' | 'disabled';

export const USER_FILTER_OPTIONS: readonly SegmentedOption<UserFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'admins', label: 'Admins' },
  { value: 'users', label: 'Users' },
  { value: 'disabled', label: 'Disabled' },
];

/** Heaviest users first: today, then this month. */
export function byUsage(a: UserView, b: UserView): number {
  return b.usedToday - a.usedToday || b.usedThisMonth - a.usedThisMonth;
}

/** `query` must already be trimmed and lower-cased. */
function matchesQuery(user: UserView, query: string): boolean {
  if (!query) return true;
  return user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query);
}

function matchesFilter(user: UserView, filter: UserFilter): boolean {
  switch (filter) {
    case 'admins':
      return user.role === 'admin';
    case 'users':
      return user.role !== 'admin';
    case 'disabled':
      return user.disabled;
    default:
      return true;
  }
}

/** Applies the search text and the role/status filter. Input order is kept. */
export function filterUsers(users: readonly UserView[], search: string, filter: UserFilter): UserView[] {
  const query = search.trim().toLowerCase();
  return users.filter((user) => matchesFilter(user, filter) && matchesQuery(user, query));
}

export interface UserSummary {
  total: number;
  admins: number;
  activeToday: number;
  disabled: number;
}

export function summarizeUsers(users: readonly UserView[]): UserSummary {
  let admins = 0;
  let activeToday = 0;
  let disabled = 0;
  for (const user of users) {
    if (user.role === 'admin') admins += 1;
    if (user.usedToday > 0) activeToday += 1;
    if (user.disabled) disabled += 1;
  }
  return { total: users.length, admins, activeToday, disabled };
}

/** First letter of the name for the avatar circle. */
export function userInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}
