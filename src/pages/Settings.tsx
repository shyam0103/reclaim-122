import { CoachSettings } from '../components/Coach'
import { useTheme } from '../hooks/useTheme'
import { useAuth } from '../hooks/useAuth'
import { Segmented } from '../components/Segmented'
import { Card } from '../components/Card'
import { DEMO_MODE } from '../lib/supabase'
import { useScope } from '../components/MissionScope'

export function Settings() {
  const { active } = useScope()
  const { theme, setTheme } = useTheme()
  const { signOut, session } = useAuth()

  return (
    <div className="px-5 pt-6 pb-28 max-w-md mx-auto flex flex-col gap-4">
      <h1 className="text-xl font-semibold tracking-tight mb-2">Settings</h1>
      <CoachSettings />

      <Card>
        <p className="text-sm font-medium mb-3">Appearance</p>
        <Segmented
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' }
          ]}
          value={theme}
          onChange={setTheme}
        />
      </Card>

      <Card>
        <p className="text-sm font-medium mb-1">Mission</p>
        <p className="text-xs text-muted dark:text-muted-dark">
          RECLAIM 122 · {active.start} to {active.end}
        </p>
        <p className="text-xs text-muted dark:text-muted-dark mt-1">
          Three-month missions begin in January 2027 and switch automatically at local midnight.
        </p>
      </Card>

      <Card>
        <p className="text-sm font-medium mb-1">Environment</p>
        <p className="text-xs text-muted dark:text-muted-dark">
          {DEMO_MODE ? 'Demo mode — synthetic data, nothing is saved to a database.' : 'Connected to your private Supabase project.'}
        </p>
        {!DEMO_MODE && session?.user.email && (
          <p className="text-xs text-muted dark:text-muted-dark mt-1">Signed in as {session.user.email}</p>
        )}
      </Card>

      {!DEMO_MODE && (
        <button
          onClick={signOut}
          className="rounded-full border border-line dark:border-line-dark py-3 text-sm font-medium text-status-red"
        >
          Sign out
        </button>
      )}
    </div>
  )
}
