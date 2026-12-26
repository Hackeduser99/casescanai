import { useEffect, useRef, useState } from 'react';
import { Menu, Search, Bell, Sun, Moon, ChevronDown, User, LogOut, CircleHelp } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { NAV_ITEMS } from './Sidebar';

function useClickOutside(onAway: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onAway();
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onAway]);
  return ref;
}

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useClickOutside(() => setProfileOpen(false));

  const current = NAV_ITEMS.find(
    (n) => n.to === location.pathname || (n.to !== '/' && location.pathname.startsWith(n.to))
  );

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-neutral-200 bg-white/80 px-4 backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/80 sm:px-6">
      <button
        onClick={onOpenMobile}
        className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <h2 className="hidden text-base font-semibold text-neutral-900 dark:text-neutral-100 sm:block">
        {current?.label ?? 'Overview'}
      </h2>

      {/* Search (visual only) */}
      <div className="relative ml-auto w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          type="search"
          placeholder="Search cases, hearings, files..."
          className="input pl-9"
          aria-label="Search"
        />
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <button
          className="relative rounded-lg p-2 text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          aria-label="Notifications (visual only)"
          title="Notifications - coming with backend"
        >
          <Bell className="h-5 w-5" />
        </button>

        {/* Profile menu (visual only) */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 rounded-lg p-1.5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-haspopup="menu"
            aria-expanded={profileOpen}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
              AK
            </span>
            <ChevronDown className="hidden h-4 w-4 text-neutral-500 sm:block" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div className="border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
                <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  Advocate A. Kumar
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Demo profile - not connected to an account
                </p>
              </div>
              <button
                className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
                role="menuitem"
              >
                <User className="h-4 w-4" /> Profile (settings)
              </button>
              <button
                className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                onClick={() => setProfileOpen(false)}
                role="menuitem"
                title="Authentication is not implemented in this phase"
              >
                <CircleHelp className="h-4 w-4" /> Sign out (unavailable)
              </button>
              <div className="border-t border-neutral-200 dark:border-neutral-800">
                <button
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-neutral-500"
                  role="menuitem"
                  disabled
                >
                  <LogOut className="h-4 w-4" /> No active session
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
