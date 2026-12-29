import { Coach } from '../components/Coach'
import { useEffect, useState } from 'react'
import { DayRecord } from '../types'
import { addDays, missionFor, missions, Period } from '../lib/dates'
import { summary } from '../lib/summary'
import { fetchAllDayRecords } from '../lib/repository'
import { useScope } from './MissionScope'

type Records = Map<string, DayRecord>
const panel = 'mb-5 rounded-card bg-surface dark:bg-surface-dark shadow-soft dark:shadow-soft-dark p-4'

function Totals({stats}: {stats: ReturnType<typeof summary>}) {
  return <dl className="grid grid-cols-3 gap-1 text-center mt-4">
    {[['Workouts', stats.workouts], ['Applications', stats.applications],
      ['Python', Math.floor(stats.minutes/60) + 'h ' + stats.minutes%60 + 'm']].map(([label, value]) =>
      <div key={label} className="flex flex-col-reverse">
        <dt className="text-xs text-muted dark:text-muted-dark">{label}</dt>
        <dd className="text-sm font-semibold tabular-nums">{value}</dd>
      </div>)}
  </dl>
}

export function YearReview({records}: {records: Records}) {
  const {range, today, yearly, select, toggle} = useScope()
  if (!yearly) return null
  return <section className={panel}>
    <h2 className="font-semibold">{range.year} · Consistency by mission</h2>
    <p className="text-xs text-muted dark:text-muted-dark mt-1">Completed days out of days elapsed</p>
    {missions(range.year).map(p => {
      const {streak, elapsed} = summary(records,p,today)
      const percent = elapsed ? 100 * streak.completedCount / elapsed : 0
      return <button key={p.start} disabled={!elapsed} onClick={() => {select(p); toggle()}}
        className="flex items-center w-full gap-3 py-2.5 text-sm disabled:opacity-50">
        <span>{p.label}</span>
        <span className="flex-1 rounded-full bg-status-blue/10 h-2">
          <span className="block rounded-full bg-status-blue h-full" style={{width: percent+'%'}} />
        </span>
        <span className="tabular-nums text-xs">{elapsed ? streak.completedCount + '/' + elapsed + ' · ' + Math.round(percent) + '%' : 'Upcoming'}</span>
      </button>
    })}
    <Totals stats={summary(records,range,today)} />
  </section>
}

export function Recap({userId}: {userId: string | null}) {
  const {active, range, today, select} = useScope()
  if (active.year === 2026 || active.start !== range.start) return null
  const previous = missionFor(addDays(active.start,-1))
  return <Previous key={previous.start} previous={previous} userId={userId} today={today} select={select} />
}

function Previous({previous, userId, today, select}: {
  previous: Period, userId: string | null, today: string, select: (p: Period) => void
}) {
  const key = 'recap:' + (userId ?? 'demo') + ':' + previous.start
  const [hidden, hide] = useState(() => localStorage.getItem(key) === 'seen')
  const [records, setRecords] = useState<Records>()
  useEffect(() => {
    if (hidden) return
    let live = true
    fetchAllDayRecords(userId,previous).then(rows => {
      if (live) setRecords(rows)
    }).catch(() => { /* Optional recap retries on the next visit. */ })
    return () => {live = false}
  }, [hidden, userId, previous.start])
  if (!records?.size || hidden) return null
  const stats = summary(records,previous,today)
  function dismiss() {
    hide(true)
    localStorage.setItem(key,'seen')
  }
  return <section className={panel}>
    <h2 className="font-semibold">{previous.label} · {previous.year} complete</h2>
    <p className="text-sm mt-1">{stats.streak.completedCount}/{previous.total} days · Longest streak {stats.streak.longest} days</p>
    <Totals stats={stats} />
    <Coach view="recap" data={{records,range:previous,today}} />
    <div className="flex justify-between mt-5 text-sm">
      <button className="text-status-blue" onClick={() => {dismiss(); select(previous)}}>Review mission</button>
      <button onClick={dismiss}>Dismiss</button>
    </div>
  </section>
}
