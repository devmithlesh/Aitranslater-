import {
  ChevronRight,
  History,
  KeyRound,
  Keyboard,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Puzzle,
  Server,
  Sun,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_SHORTCUTS, languageName, type CreditStatus } from '@verba/shared';
import { Badge, Button, Card, CardBody, CardHeader, PageHeader, SegmentedControl, Switch, useToast } from '@/components/ui';
import { useMe } from '@/features/credits/useMe';
import { clearWebHistory, setWebHistoryEnabled, useWebHistory } from '@/features/history/deviceHistory';
import { useAppDispatch, useAppSelector } from '@/store';
import { disconnected } from '@/store/connectionSlice';
import { useLogoutMutation, useSettingsQuery } from '@/store/api';
import { themeChanged, type ThemePreference } from '@/store/uiSlice';

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'language', label: 'Language', icon: Languages },
  { id: 'history', label: 'History', icon: History },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  { id: 'account', label: 'Account', icon: KeyRound },
] as const;

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: ReactNode }[] = [
  { value: 'light', label: 'Light', icon: <Sun size={14} aria-hidden /> },
  { value: 'dark', label: 'Dark', icon: <Moon size={14} aria-hidden /> },
  { value: 'system', label: 'System', icon: <Monitor size={14} aria-hidden /> },
];

function formatCredits(credits: CreditStatus): string {
  if (credits.limit === null) return 'Unlimited';
  return `${credits.used} of ${credits.limit} used today (${credits.remaining ?? 0} left)`;
}

/** A section card with a standard heading. The id doubles as the in-page nav anchor. */
function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <Card className="overflow-hidden rounded-2xl">
        <CardHeader
          icon={<Icon size={17} aria-hidden />}
          title={<span id={`${id}-title`}>{title}</span>}
          description={description}
        />
        <CardBody className="space-y-4">{children}</CardBody>
      </Card>
    </section>
  );
}

/** Shortcut string such as "Alt+Shift+V" rendered as individual key caps. */
function Keys({ combo }: { combo: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {combo.split('+').map((key) => (
        <kbd
          key={key}
          className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border border-border-strong bg-surface-2 px-1.5 font-sans text-[12px] font-semibold text-fg"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">{label}</p>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function NavRow({ to, icon: Icon, title, description }: { to: string; icon: LucideIcon; title: string; description: string }) {
  return (
    <Link
      to={to}
      className="group flex min-h-[3.5rem] items-center gap-3 rounded-xl border border-border px-4 py-3 transition-colors duration-150 hover:border-border-strong hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted group-hover:text-brand" aria-hidden>
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-[13px] text-muted">{description}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-subtle transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export default function SettingsPage() {
  const { me, isAdmin, isLoading: meLoading } = useMe();
  const settings = useSettingsQuery();
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const history = useWebHistory();
  const toast = useToast();
  const [logout, logoutState] = useLogoutMutation();
  const [confirmClear, setConfirmClear] = useState(false);

  async function handleLogout() {
    try {
      await logout().unwrap();
    } catch {
      /* The server may already have dropped the session; the local sign-out still applies. */
    }
    dispatch(disconnected());
  }

  const name = me?.name ?? '';
  const initial = name.trim().charAt(0).toUpperCase() || '?';

  // Section nav: anchors only, shown on desktop. On mobile the cards simply stack.
  const nav = (
    <nav aria-label="Settings sections" className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
      <ul className="space-y-0.5">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
            >
              <Icon size={15} aria-hidden />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader title="Settings" description="Your profile, preferences and account." />

      <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10">
        {nav}

        <div className="min-w-0 space-y-6">
          {/* 1. Profile (read-only) */}
          <Section id="profile" icon={UserRound} title="Profile" description="Your account details.">
            {me ? (
              <div className="flex items-center gap-4">
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-soft text-lg font-semibold text-brand"
                  aria-hidden
                >
                  {initial}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-base font-semibold text-fg">{me.name}</p>
                  {me.email && <p className="break-all text-[13px] text-muted">{me.email}</p>}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">{meLoading ? 'Loading your profile...' : 'Profile unavailable right now.'}</p>
            )}
            {me && (
              <dl className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
                <div>
                  <dt className="text-[12.5px] text-muted">Role</dt>
                  <dd className="mt-1">
                    <Badge tone={me.role === 'admin' ? 'brand' : 'neutral'}>{me.role === 'admin' ? 'Admin' : 'Member'}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-[12.5px] text-muted">Plan</dt>
                  <dd className="mt-1 text-sm font-medium capitalize text-fg">{me.plan}</dd>
                </div>
                <div>
                  <dt className="text-[12.5px] text-muted">Credits today</dt>
                  <dd className="mt-1 text-sm font-medium text-fg">{formatCredits(me.credits)}</dd>
                </div>
              </dl>
            )}
          </Section>

          {/* 2. Appearance */}
          <Section id="appearance" icon={Palette} title="Appearance" description="Choose how Verba looks on this device.">
            <Row label="Theme" description="System follows your device setting.">
              <SegmentedControl
                ariaLabel="Theme"
                options={THEME_OPTIONS}
                value={theme}
                onChange={(value) => dispatch(themeChanged(value))}
              />
            </Row>
          </Section>

          {/* 3. Language: the website has no settings update endpoint, so this is read-only */}
          <Section id="language" icon={Languages} title="Language preferences" description="Your default translation language.">
            <Row label="Default translate-to language" description="Change it in the Verba extension's settings.">
              <p className="text-sm font-medium text-fg" aria-live="polite">
                {settings.data ? languageName(settings.data.defaultTargetLang) : settings.isError ? 'Unavailable' : 'Loading...'}
              </p>
            </Row>
          </Section>

          {/* 4. Translation history (this browser only) */}
          <Section
            id="history"
            icon={History}
            title="Translation history"
            description="Stays only in this browser. It is never sent to Verba's servers."
          >
            <Switch
              checked={history.enabled}
              onChange={(checked) => setWebHistoryEnabled(checked)}
              label="Keep recent translations in this browser"
              description="Turning this off stops new translations from being saved."
            />
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted" aria-live="polite">
                {history.entries.length === 0
                  ? 'No saved translations.'
                  : `${history.entries.length} saved translation${history.entries.length === 1 ? '' : 's'}.`}
              </p>
              {history.entries.length > 0 &&
                (confirmClear ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-fg">Delete all saved translations?</span>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        clearWebHistory();
                        setConfirmClear(false);
                        toast.success('History cleared');
                      }}
                    >
                      Yes, clear
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirmClear(false)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" icon={Trash2} className="text-danger" onClick={() => setConfirmClear(true)}>
                    Clear history
                  </Button>
                ))}
            </div>
          </Section>

          {/* 5. Keyboard shortcuts (extension) */}
          <Section id="shortcuts" icon={Keyboard} title="Keyboard shortcuts" description="Shortcuts for the Verba Chrome extension.">
            <Row label="Open Verba">
              <Keys combo={DEFAULT_SHORTCUTS.openPopup} />
            </Row>
            <Row label="Translate what you typed">
              <Keys combo={DEFAULT_SHORTCUTS.translateInPlace} />
            </Row>
            <p className="border-t border-border pt-4 text-[13px] text-muted">Change them at chrome://extensions/shortcuts</p>
          </Section>

          {/* 6. Account */}
          <Section id="account" icon={KeyRound} title="Account" description="Manage your sign-in and extension connection.">
            <div className="space-y-3">
              {me?.hasPassword && (
                <NavRow to="/account/password" icon={KeyRound} title="Change password" description="Update the password you sign in with." />
              )}
              <NavRow
                to="/account/extension"
                icon={Puzzle}
                title="Connect the Chrome extension"
                description="Link the extension to this account."
              />
            </div>
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-muted">Signing out ends this session on this browser.</p>
              <Button variant="outline" icon={LogOut} loading={logoutState.isLoading} onClick={() => void handleLogout()}>
                Log out
              </Button>
            </div>
          </Section>

          {/* 7. API configuration (admins only) */}
          {isAdmin && (
            <Section id="api" icon={Server} title="API configuration" description="Admin only.">
              <NavRow
                to="/settings/providers"
                icon={Server}
                title="AI providers and keys"
                description="Choose which AI providers Verba uses and manage their API keys."
              />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
