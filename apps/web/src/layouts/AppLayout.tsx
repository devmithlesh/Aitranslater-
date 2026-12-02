import {
  Activity,
  LayoutDashboard,
  Languages,
  MessageSquareText,
  Monitor,
  Moon,
  Settings,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Suspense } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { IconButton, Spinner } from '@/components/ui';
import { AccountMenu } from '@/features/auth/AccountMenu';
import { useMe } from '@/features/credits/useMe';
import { useAppDispatch, useAppSelector } from '@/store';
import { themeChanged, type ThemePreference } from '@/store/uiSlice';
import { cn } from '@/utils/cn';
import { Logo } from './Logo';

const THEME_ORDER: ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor };

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
}

/** The whole app's destinations. People who are not admins see Translator and Settings only. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, adminOnly: true },
  { to: '/translate', label: 'Translator', icon: Languages },
  { to: '/users', label: 'Users', icon: Users, adminOnly: true },
  { to: '/usage', label: 'API Usage', icon: Activity, adminOnly: true },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareText, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function useNavItems(): readonly NavItem[] {
  const { isAdmin } = useMe();
  return NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);
}

/** Desktop: dark sidebar. Tablet/phone: top bar + bottom navigation. */
export function AppLayout() {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]!;
  const items = useNavItems();
  const location = useLocation();
  const title = items.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)))?.label;

  return (
    <div className="min-h-screen lg:pl-64">
      <aside
        aria-label="Main"
        className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar px-4 py-5 text-sidebar-fg lg:flex"
      >
        <div className="px-2 [&_span]:text-sidebar-fg">
          <Logo />
        </div>
        <nav className="mt-8 flex-1">
          <ul className="space-y-1">
            {items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'pressable flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                      isActive
                        ? 'bg-brand-gradient text-brand-fg shadow-glow'
                        : 'text-sidebar-muted hover:bg-sidebar-2 hover:text-sidebar-fg',
                    )
                  }
                >
                  <Icon size={18} strokeWidth={2} aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <p className="px-3 text-[11.5px] leading-5 text-sidebar-muted">Verba · AI translation for every text box</p>
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-md sm:px-6">
        <div className="lg:hidden">
          <Logo />
        </div>
        {title && <h1 className="hidden text-[15px] font-semibold text-fg lg:block">{title}</h1>}
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            icon={THEME_ICONS[theme]}
            label={`Theme: ${theme} (switch to ${nextTheme})`}
            onClick={() => dispatch(themeChanged(nextTheme))}
          />
          <AccountMenu />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
        <Suspense
          fallback={
            <div className="flex justify-center py-24 text-brand">
              <Spinner size={22} />
            </div>
          }
        >
          {/* Re-keyed per page so every screen eases in, like an iOS push. */}
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </Suspense>
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'pressable flex h-16 flex-col items-center justify-center gap-1 px-1 text-[10.5px] font-medium',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/60',
                    isActive ? 'text-brand' : 'text-muted hover:text-fg',
                  )
                }
              >
                <Icon size={20} strokeWidth={2} aria-hidden />
                <span className="w-full truncate text-center">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
