import { useState } from 'react';
import { Sun, Moon, Monitor, Bell, Info, Save, ShieldCheck, Check } from 'lucide-react';
import { PageHeader, FeatureUnavailableNotice } from '../components/ui/Primitives';
import { useTheme } from '../context/ThemeContext';
import type { ReactNode } from 'react';

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? 'bg-blue-600' : 'bg-neutral-300 dark:bg-neutral-700'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          on ? 'translate-x-5' : ''
        }`}
      />
    </button>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2>
      {description && (
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{description}</p>
      )}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { theme, setThemeSafe } = useThemeSafe();
  const [notifications, setNotifications] = useState({
    hearingReminders: true,
    dailyDigest: false,
    verificationAlerts: true,
  });
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Preferences for the CaseScan AI application." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Appearance */}
        <Section title="Appearance" description="Choose how CaseScan AI looks on this device.">
          <div className="space-y-2">
            {(
              [
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'system', label: 'Follow system', icon: Monitor },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                onClick={() => setThemeSafe(value)}
                className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-sm transition-colors ${
                  theme === value
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                    : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800/60'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" /> {label}
                </span>
                {theme === value && <Check className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </Section>

        {/* Profile */}
        <Section title="Profile" description="Your display information (placeholder).">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-lg font-semibold text-white">
              AK
            </span>
            <div className="flex-1 space-y-3">
              <div>
                <label htmlFor="name" className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">
                  Display name
                </label>
                <input id="name" className="input" defaultValue="Advocate A. Kumar" />
              </div>
              <div>
                <label htmlFor="email" className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">
                  Email
                </label>
                <input
                  id="email"
                  className="input"
                  defaultValue="advocate@example.com"
                  type="email"
                />
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
            Profile fields are placeholders and are not saved anywhere in this phase.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <button
              className="btn-primary"
              onClick={() => {
                setSaved(true);
                window.setTimeout(() => setSaved(false), 2000);
              }}
            >
              {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saved ? 'Saved (demo)' : 'Save profile'}
            </button>
          </div>
        </Section>

        {/* Notifications */}
        <Section
          title="Notifications"
          description="Choose what you want to be alerted about (visual only for now)."
        >
          <div className="space-y-4">
            {(
              [
                { key: 'hearingReminders', label: 'Hearing reminders', hint: 'Alert me the day before a hearing' },
                { key: 'dailyDigest', label: 'Daily digest', hint: 'One email each morning with today\u2019s hearings' },
                { key: 'verificationAlerts', label: 'Verification alerts', hint: 'Notify me when extracted data needs review' },
              ] as const
            ).map(({ key, label, hint }) => (
              <div key={key} className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  <div>
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{label}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{hint}</p>
                  </div>
                </div>
                <Toggle
                  on={notifications[key]}
                  onChange={() => setNotifications((n) => ({ ...n, [key]: !n[key] }))}
                  label={label}
                />
              </div>
            ))}
          </div>
          <div className="mt-4">
            <FeatureUnavailableNotice>
              Email and push delivery will be configured when the backend is connected.
            </FeatureUnavailableNotice>
          </div>
        </Section>

        {/* About */}
        <Section title="Application information">
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">Application</dt>
              <dd className="font-medium text-neutral-900 dark:text-neutral-100">CaseScan AI</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">Version</dt>
              <dd className="font-medium text-neutral-900 dark:text-neutral-100">
                0.1.0 (frontend foundation)
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">Backend</dt>
              <dd className="font-medium text-amber-600 dark:text-amber-400">Not connected</dd>
            </div>
          </dl>
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            This is the frontend foundation. PDF scanning, court integrations and data storage will
            arrive with the backend phase.
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            No external services are connected and no secrets are stored in the app.
          </div>
        </Section>
      </div>
    </div>
  );
}

// Small wrapper so the system option can fall back to the OS preference.
function useThemeSafe() {
  const { theme, toggleTheme } = useTheme();
  const setThemeSafe = (value: 'light' | 'dark' | 'system') => {
    if (value === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if ((prefersDark && theme === 'light') || (!prefersDark && theme === 'dark')) toggleTheme();
    } else if (value !== theme) {
      toggleTheme();
    }
  };
  return { theme: theme as 'light' | 'dark', setThemeSafe };
}
