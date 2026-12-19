import type { ReactNode } from 'react';
import {
  Bell,
  Compass,
  FolderKanban,
  Home,
  Layers,
  LogOut,
  MessageSquare,
  Moon,
  Sun,
  Trophy,
  UserCog,
  CalendarDays,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { getLevelInfo } from '../../lib/utils.ts';
import type { NavTab } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadCount: number;
  onOpenNotifications: () => void;
  pageTitle: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home; mobile?: boolean }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home, mobile: true },
  { id: 'discover', label: 'Discover', icon: Compass, mobile: true },
  { id: 'projects', label: 'Projects', icon: FolderKanban, mobile: true },
  { id: 'hackathons', label: 'Hackathons', icon: CalendarDays },
  { id: 'workspace', label: 'Workspace', icon: MessageSquare, mobile: true },
  { id: 'portfolio', label: 'Leaderboard', icon: Trophy, mobile: true },
  { id: 'profile', label: 'Profile', icon: UserCog },
];

export function AppShell({
  activeTab,
  onSelectTab,
  unreadCount,
  onOpenNotifications,
  pageTitle,
  headerAction,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const levelInfo = getLevelInfo(user?.xp ?? 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0F172A]">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            TeamFinder
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom User Card */}
        {user && (
          <div className="border-t border-slate-100 dark:border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <Avatar src={user.avatarUrl} name={user.fullName} color={user.avatarColor} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.fullName}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Lvl {levelInfo.level} · {user.xp} XP
                </p>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-violet-600 transition-all duration-500"
                style={{ width: `${levelInfo.progressPct}%` }}
              />
            </div>
            <button
              onClick={logout}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[252px]">
        <header className="glass-surface sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white lg:hidden shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerAction}
            <button
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle light and dark theme"
            >
              {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
            <button
              onClick={onOpenNotifications}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              aria-label="Open notifications"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-semibold font-mono text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {user && (
              <>
                <button
                  onClick={() => onSelectTab('profile')}
                  className="hidden sm:flex items-center rounded-full focus-visible:ring-2 focus-visible:ring-violet-600"
                  aria-label="Open profile settings"
                >
                  <Avatar src={user.avatarUrl} name={user.fullName} color={user.avatarColor} size="sm" />
                </button>
                <button
                  onClick={logout}
                  title="Log out"
                  aria-label="Log out"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 sm:px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 dark:hover:border-rose-900/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-7 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="glass-surface fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-slate-200/80 dark:border-slate-800/80 px-1 lg:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors ${
                active ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
