import type { UserView } from '@verba/shared';
import { Badge, Card } from '@/components/ui';
import { formatNumber, formatRelative } from '@/utils/format';
import { UserActionsMenu, type UserAction } from './UserActionsMenu';
import { userInitial } from './usersView';

export interface BusyUser {
  id: string;
  action: UserAction;
}

export interface UsersListProps {
  users: readonly UserView[];
  /** The signed-in admin's user id; their own row gets no actions. */
  selfId: string | null;
  busy: BusyUser | null;
  onAction: (user: UserView, action: UserAction) => void;
}

function limitLabel(user: UserView): string {
  return user.effectiveLimit === null ? 'Unlimited' : formatNumber(user.effectiveLimit);
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-[13px] font-semibold text-brand-fg"
    >
      {userInitial(name)}
    </span>
  );
}

/** Role and status badges. The "You" marker is shown next to the signed-in admin's own row. */
function StatusBadges({ user, isSelf }: { user: UserView; isSelf: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {user.role === 'admin' ? <Badge tone="brand">Admin</Badge> : <Badge>User</Badge>}
      {user.disabled && (
        <Badge tone="danger" dot>
          Disabled
        </Badge>
      )}
      {isSelf && <Badge>You</Badge>}
    </div>
  );
}

function SelfPlaceholder() {
  return (
    <span className="px-2 text-muted" aria-label="No actions on your own account">
      —
    </span>
  );
}

export function UsersList({ users, selfId, busy, onAction }: UsersListProps) {
  return (
    <>
      {/* Desktop and tablet: table. */}
      <Card className="hidden md:block">
        <table className="w-full text-left text-[14px]">
            <thead className="border-b border-border text-[12.5px] text-subtle">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  User
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Role
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Today
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  This month
                </th>
                <th scope="col" className="hidden px-4 py-3 text-right font-medium xl:table-cell">
                  Limit
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
                  Last used
                </th>
                <th scope="col" className="w-16 px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((user) => {
                const isSelf = user.id === selfId;
                return (
                  <tr key={user.id} className="align-middle transition-colors hover:bg-surface-2/60">
                    <td className="px-5 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={user.name} />
                        <div className="min-w-0">
                          <div className="break-words font-semibold text-fg">{user.name}</div>
                          <div className="break-all text-[13px] text-muted">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadges user={user} isSelf={isSelf} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-fg">{formatNumber(user.usedToday)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-fg">{formatNumber(user.usedThisMonth)}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums text-muted xl:table-cell">{limitLabel(user)}</td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-muted lg:table-cell">{formatRelative(user.lastUsedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {isSelf ? (
                        <SelfPlaceholder />
                      ) : (
                        <div className="flex justify-end">
                          <UserActionsMenu
                            user={user}
                            busy={busy?.id === user.id}
                            onAction={(action) => onAction(user, action)}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
        </table>
      </Card>

      {/* Mobile: one stacked card per user. */}
      <ul className="space-y-3 md:hidden" aria-label="Users">
        {users.map((user) => {
          const isSelf = user.id === selfId;
          return (
            <li key={user.id}>
              <Card className="space-y-4 p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={user.name} />
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-semibold text-fg">{user.name}</div>
                    <div className="break-all text-[13px] text-muted">{user.email}</div>
                  </div>
                  {isSelf ? (
                    <SelfPlaceholder />
                  ) : (
                    <UserActionsMenu
                      user={user}
                      busy={busy?.id === user.id}
                      onAction={(action) => onAction(user, action)}
                    />
                  )}
                </div>

                <StatusBadges user={user} isSelf={isSelf} />

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-surface-2 p-3 text-[13px]">
                  <div className="min-w-0">
                    <dt className="text-[12px] text-subtle">Today</dt>
                    <dd className="font-semibold tabular-nums text-fg">{formatNumber(user.usedToday)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-subtle">This month</dt>
                    <dd className="font-semibold tabular-nums text-fg">{formatNumber(user.usedThisMonth)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-subtle">Limit</dt>
                    <dd className="font-semibold tabular-nums text-fg">{limitLabel(user)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] text-subtle">Last used</dt>
                    <dd className="font-semibold text-fg">{formatRelative(user.lastUsedAt)}</dd>
                  </div>
                </dl>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
