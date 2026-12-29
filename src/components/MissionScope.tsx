import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { missionFor, missions, period, Period, todayIso } from '../lib/dates'

type Scope = {
  today: string
  range: Period
  active: Period
  yearly: boolean
  select: (p: Period) => void
  toggle: () => void
}

const Context = createContext<Scope | null>(null)
export function useScope() {
  return useContext(Context)!
}

export function MissionScope({children}: {children: ReactNode}) {
  const [today, setToday] = useState(() => todayIso())
  const [selection, setSelection] = useState<Period>()
  const [annual, setAnnual] = useState(false)
  const {pathname} = useLocation()
  useEffect(() => {
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      const now = new Date()
      setToday(todayIso(now))
      const midnight = new Date(now)
      midnight.setHours(24,0,0,0)
      timer = window.setTimeout(refresh, +midnight - +now + 50)
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const active = useMemo(() => missionFor(today), [today])
  const selected = selection ?? active
  const yearly = annual && pathname.startsWith('/analytics') && selected.year > 2026
  const range = useMemo(() => yearly ? period(selected.year) : selected, [yearly, selected])
  return <Context.Provider value={{today, active, range, yearly,
    select: p => setSelection(p.start === active.start ? undefined : p),
    toggle: () => setAnnual(v => !v)
  }}>{children}</Context.Provider>
}

export function MissionPicker({analytics = false}) {
  const {today, range, active, select, yearly, toggle} = useScope()
  const years = Array.from({length: active.year - 2025}, (_,i) => active.year-i)
  const tab = (on: boolean) => 'flex-1 rounded-xl py-2.5 text-sm font-medium disabled:opacity-40 ' +
    (on ? 'bg-status-blue text-white shadow-sm' : 'hover:bg-status-blue/10')
  return <section aria-label="Mission selection" className="my-4 space-y-3">
    <div className="flex items-center justify-between text-sm">
      <select aria-label="Year" className="bg-transparent font-semibold py-2 dark:[color-scheme:dark]"
        value={range.year} onChange={e => {
          const y = Number(e.target.value)
          select(y === active.year ? active : missions(y)[0])
        }}>
        {years.map(y => <option key={y}>{y}</option>)}
      </select>
      {range.year === 2026 ? <span>Original mission · Sep – Dec</span> :
        analytics ? <button className="text-status-blue font-medium py-2" onClick={toggle}>
          {yearly ? 'View mission' : 'View yearly analytics'}
        </button> : <span>{range.months[0].label.slice(0,3)} – {range.months[2].label.slice(0,3)}</span>}
    </div>
    {!yearly && range.quarter > 0 && <div className="flex gap-1 rounded-2xl p-1 bg-status-blue/10">
      {missions(range.year).map(p => <button key={p.start} disabled={p.start > today}
        className={tab(p.start === range.start)} aria-pressed={p.start === range.start}
        onClick={() => select(p)}>{p.label}{p.end < today ? ' ✓' : p.start === active.start ? ' •' : ''}</button>)}
    </div>}
    {range.end < today && <button onClick={() => select(active)} className="text-sm text-status-blue">
      Return to current {yearly ? 'year' : 'mission'} →
    </button>}
  </section>
}
