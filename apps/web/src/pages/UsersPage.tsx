import type { UserView } from '@verba/shared';
import { Plus, Search, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SegmentedControl,
  Skeleton,
  useToast,
} from '@/components/ui';
import { AddUserForm } from '@/features/admin/AddUserForm';
import { DeleteUserDialog } from '@/features/admin/DeleteUserDialog';
import type { UserAction } from '@/features/admin/UserActionsMenu';
import { UsersList, type BusyUser } from '@/features/admin/UsersList';
import { TemporaryPasswordReveal, type RevealedPassword } from '@/features/admin/TemporaryPasswordReveal';
import {
  byUsage,
  filterUsers,
  summarizeUsers,
  USER_FILTER_OPTIONS,
  type UserFilter,
} from '@/features/admin/usersView';
import {
  errorMessage,
  useDeleteUserMutation,
  useMeQuery,
  useResetUserPasswordMutation,
  useUpdateUserMutation,
  useUsersQuery,
} from '@/store/api';
import { formatNumber } from '@/utils/format';

function StatCard({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card className="p-4">
      <dt className="text-[12.5px] text-subtle">{label}</dt>
      <dd className="mt-1 text-[22px] font-semibold tabular-nums tracking-tight text-fg">{value}</dd>
    </Card>
  );
}

export default function UsersPage() {
  const users = useUsersQuery();
  const me = useMeQuery();
  const [resetPassword, resetState] = useResetUserPasswordMutation();
  const [updateUser, updateState] = useUpdateUserMutation();
  const [removeUser, deleteState] = useDeleteUserMutation();
  const toast = useToast();

  const [adding, setAdding] = useState(false);
  const [revealed, setRevealed] = useState<RevealedPassword | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UserView | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const revealRef = useRef<HTMLDivElement>(null);

  const selfId = me.data?.userId ?? null;
  const loaded = users.data !== undefined;
  const statValue = (n: number) => (loaded ? formatNumber(n) : '—');

  const summary = useMemo(() => summarizeUsers(users.data ?? []), [users.data]);
  const rows = useMemo(
    () => filterUsers([...(users.data ?? [])].sort(byUsage), search, filter),
    [users.data, search, filter],
  );
  const filtersActive = search.trim() !== '' || filter !== 'all';

  // Keep the one-time password in view when it is issued from a row far down the list.
  useEffect(() => {
    if (revealed) revealRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [revealed]);

  const busy: BusyUser | null = resetState.isLoading
    ? { id: resetState.originalArgs ?? '', action: 'reset' }
    : updateState.isLoading
      ? { id: updateState.originalArgs?.id ?? '', action: 'toggle-disabled' }
      : deleteState.isLoading
        ? { id: deleteState.originalArgs ?? '', action: 'delete' }
        : null;

  async function handleReset(user: UserView) {
    try {
      const result = await resetPassword(user.id).unwrap();
      // Drop the password from RTK Query's mutation state right away; only component state keeps it.
      resetState.reset();
      setRevealed({ name: result.user.name, password: result.temporaryPassword });
      toast.success(`Password reset for ${user.name}`, 'Copy the new temporary password now.');
    } catch (err) {
      toast.error(`Could not reset ${user.name}'s password`, errorMessage(err));
    }
  }

  async function handleToggleDisabled(user: UserView) {
    const disabled = !user.disabled;
    try {
      await updateUser({ id: user.id, patch: { disabled } }).unwrap();
      toast.success(disabled ? `${user.name} disabled` : `${user.name} enabled`);
    } catch (err) {
      toast.error(`Could not ${disabled ? 'disable' : 'enable'} ${user.name}`, errorMessage(err));
    }
  }

  async function confirmDelete() {
    const user = pendingDelete;
    if (!user) return;
    try {
      await removeUser(user.id).unwrap();
      setPendingDelete(null);
      toast.success(`${user.name} deleted`);
    } catch (err) {
      setPendingDelete(null);
      toast.error(`Could not delete ${user.name}`, errorMessage(err));
    }
  }

  function handleAction(user: UserView, action: UserAction) {
    // The signed-in admin's own row never offers actions (the server rejects them anyway).
    if (user.id === selfId) return;
    switch (action) {
      case 'reset':
        void handleReset(user);
        break;
      case 'toggle-disabled':
        void handleToggleDisabled(user);
        break;
      case 'delete':
        setPendingDelete(user);
        break;
    }
  }

  const closeDelete = useCallback(() => setPendingDelete(null), []);

  let content: ReactNode;
  if (users.isError && !users.data) {
    content = <ErrorState error={users.error} onRetry={() => void users.refetch()} />;
  } else if (!users.data) {
    content = (
      <Card className="divide-y divide-border" aria-busy aria-label="Loading users">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </Card>
    );
  } else if (users.data.length === 0) {
    content = (
      <Card>
        <EmptyState icon={Users} title="No users yet — add one to share your Verba server." />
      </Card>
    );
  } else if (rows.length === 0) {
    content = (
      <Card>
        <EmptyState
          icon={Search}
          title="No users match"
          description="Try a different name, email or filter."
          action={
            filtersActive ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                Clear search and filter
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  } else {
    content = (
      <>
        {users.isError && (
          <ErrorState compact error={users.error} onRetry={() => void users.refetch()} className="mb-3" />
        )}
        <UsersList users={rows} selfId={selfId} busy={busy} onAction={handleAction} />
      </>
    );
  }

  return (
    <div className="animate-slide-up">
      <PageHeader
        title="Users"
        description="Everyone with a Verba account and how much they use it."
        icon={<Users size={20} aria-hidden />}
        actions={
          <Button
            variant={adding ? 'outline' : 'primary'}
            icon={adding ? X : Plus}
            aria-expanded={adding}
            onClick={() => setAdding((open) => !open)}
          >
            {adding ? 'Close' : 'Add user'}
          </Button>
        }
      />

      <div className="space-y-6">
        {revealed && (
          <div ref={revealRef}>
            <TemporaryPasswordReveal {...revealed} onDismiss={() => setRevealed(null)} />
          </div>
        )}

        {adding && (
          <AddUserForm
            onCreated={(next) => {
              setRevealed(next);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Total users" value={statValue(summary.total)} />
          <StatCard label="Admins" value={statValue(summary.admins)} />
          <StatCard label="Active today" value={statValue(summary.activeToday)} />
          <StatCard label="Disabled" value={statValue(summary.disabled)} />
        </dl>

        <section aria-labelledby="users-heading" className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h2 id="users-heading" className="text-[16px] font-semibold tracking-tight text-fg">
              Everyone
              {loaded && (
                <span className="ml-2 text-[13px] font-normal tabular-nums text-muted">
                  {filtersActive ? `${formatNumber(rows.length)} of ${formatNumber(summary.total)}` : formatNumber(summary.total)}
                </span>
              )}
            </h2>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search
                  size={15}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle"
                />
                <Input
                  type="search"
                  aria-label="Search users by name or email"
                  placeholder="Search name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  autoComplete="off"
                  className="pl-9"
                />
              </div>
              <SegmentedControl
                ariaLabel="Filter users"
                size="sm"
                options={USER_FILTER_OPTIONS}
                value={filter}
                onChange={setFilter}
                className="max-w-full overflow-x-auto"
              />
            </div>
          </div>

          {content}
        </section>
      </div>

      {pendingDelete && (
        <DeleteUserDialog
          user={pendingDelete}
          busy={deleteState.isLoading}
          onCancel={closeDelete}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}
