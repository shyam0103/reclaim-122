import { MISSION_END, MISSION_START, MISSION_TOTAL_DAYS } from '../types'

/** All date math treats dates as plain YYYY-MM-DD strings / UTC-noon Dates to avoid
 * timezone drift moving a date across midnight. */

export function toDate(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`)
}

export function toIso(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function todayIso(now = new Date()): string {
  // Local demo review only. A private build always uses the actual device date.
  if (import.meta.env.VITE_DEMO_MODE === 'true' && typeof window !== 'undefined') {
    const preview = new URLSearchParams(window.location.search).get('previewDate')
    if (preview && preview <= '2099-12-31' && isWithinMission(preview)) return preview
  }
  return toIso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))
}

export function isWithinMission(iso: string): boolean {
  return iso >= MISSION_START && /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    Number.isFinite(+toDate(iso)) && toIso(toDate(iso)) === iso
}

export function period(year: number, quarter = 0) {
  const original = year === 2026
  const first = original ? 9 : quarter ? quarter * 3 - 2 : 1
  const count = original ? 4 : quarter ? 3 : 12
  const start = toIso(new Date(Date.UTC(year, first - 1, 1)))
  const end = toIso(new Date(Date.UTC(year, first + count - 1, 0)))
  const months = Array.from({length: count}, (_, i) => ({
    year, month: first + i,
    label: new Date(year, first + i - 1, 1).toLocaleString('en', {month:'long', year:'numeric'})
  }))
  const total = (+toDate(end) - +toDate(start)) / 86400000 + 1
  const label = original ? 'Original mission' : quarter ? 'M' + quarter : 'Year'
  return {year, quarter, start, end, months, total, label,
    name: original ? 'RECLAIM 122' : 'RECLAIM 122 ' + year + ' Q' + quarter}
}

export type Period = ReturnType<typeof period>

export function missionFor(date: string) {
  if (!isWithinMission(date) || date <= MISSION_END) return period(2026)
  return period(Number(date.slice(0,4)), Math.ceil(Number(date.slice(5,7)) / 3))
}

export function missions(year: number) {
  return year === 2026 ? [period(year)] : [1,2,3,4].map(q => period(year,q))
}

export function isFutureDate(iso: string, referenceIso: string = todayIso()): boolean {
  return iso > referenceIso
}

/** Mission day number, 1-indexed. Returns null if outside the mission window. */
export function missionDayNumber(iso: string): number | null {
  if (!isWithinMission(iso)) return null
  const start = toDate(missionFor(iso).start)
  const d = toDate(iso)
  const diffDays = Math.round((d.getTime() - start.getTime()) / 86400000)
  return diffDays + 1
}

export function daysRemaining(referenceIso: string = todayIso()): number {
  const day = missionDayNumber(referenceIso)
  if (day === null) {
    return referenceIso < MISSION_START ? MISSION_TOTAL_DAYS : 0
  }
  return Math.max(0, missionFor(referenceIso).total - day)
}

export function addDays(iso: string, n: number): string {
  const d = toDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toIso(d)
}

export function allMissionDates(range = period(2026)): string[] {
  const dates: string[] = []
  let cur = range.start
  while (cur <= range.end) {
    dates.push(cur)
    cur = addDays(cur, 1)
  }
  return dates
}

export function monthDates(year: number, month: number /* 1-12 */): string[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const dates: string[] = []
  const m = first.getUTCMonth()
  while (first.getUTCMonth() === m) {
    dates.push(toIso(first))
    first.setUTCDate(first.getUTCDate() + 1)
  }
  return dates
}
