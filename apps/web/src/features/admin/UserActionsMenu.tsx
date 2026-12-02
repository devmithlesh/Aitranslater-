import type { UserView } from '@verba/shared';
import { KeyRound, MoreHorizontal, Trash2, UserCheck, UserX, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Spinner } from '@/components/ui';
import { cn } from '@/utils/cn';

export type UserAction = 'reset' | 'toggle-disabled' | 'delete';

interface MenuItem {
  action: UserAction;
  label: string;
  icon: LucideIcon;
  danger?: boolean;
}

/**
 * "More" button with a plain list of actions (not an ARIA menu, so no arrow-key contract is implied).
 * Closes on Escape, on outside click, and after an action is chosen. Not rendered for the signed-in admin.
 */
export function UserActionsMenu({
  user,
  busy,
  onAction,
}: {
  user: UserView;
  busy: boolean;
  onAction: (action: UserAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const items: MenuItem[] = [
    { action: 'reset', label: 'Reset password', icon: KeyRound },
    user.disabled
      ? { action: 'toggle-disabled', label: 'Enable account', icon: UserCheck }
      : { action: 'toggle-disabled', label: 'Disable account', icon: UserX },
    { action: 'delete', label: 'Delete user', icon: Trash2, danger: true },
  ];

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus();

    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function choose(action: UserAction) {
    setOpen(false);
    onAction(action);
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Actions for ${user.name}`}
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg',
          open && 'bg-surface-2 text-fg',
        )}
      >
        {busy ? <Spinner size={16} /> : <MoreHorizontal size={18} aria-hidden />}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-border bg-surface p-1 shadow-pop origin-top-right animate-scale-in"
        >
          <ul className="space-y-0.5">
            {items.map((item) => (
              <li key={item.action + item.label}>
                <button
                  type="button"
                  onClick={() => choose(item.action)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors',
                    item.danger ? 'text-danger hover:bg-danger-soft' : 'text-fg hover:bg-surface-2',
                  )}
                >
                  <item.icon size={15} aria-hidden className="shrink-0" />
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
