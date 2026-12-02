import type { UserView } from '@verba/shared';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui';

/** Modal confirmation for deleting an account. Focus starts on Cancel, Tab stays inside, Escape closes. */
export function DeleteUserDialog({
  user,
  busy,
  onCancel,
  onConfirm,
}: {
  user: UserView;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fg/30 p-4 backdrop-blur-sm sm:items-center">
      <div className="absolute inset-0" aria-hidden onClick={() => !busy && onCancel()} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-pop animate-slide-up"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
            <AlertTriangle size={18} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="break-words text-[16px] font-semibold text-fg">
              Delete {user.name}?
            </h2>
            <p id={descId} className="mt-1 text-[13.5px] text-muted">
              This removes their account, usage and feedback. This cannot be undone.
            </p>
            <p className="mt-2 break-all text-[12.5px] text-subtle">{user.email}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={cancelRef} variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" icon={Trash2} loading={busy} onClick={onConfirm}>
            Delete user
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
