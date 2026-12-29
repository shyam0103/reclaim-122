import { useCallback, useEffect, useMemo, useState } from 'react'
import { DayRecord, GOAL_ORDER, GoalKey, Status, StreakInfo } from '../types'
import { allMissionDates, missionFor, missionDayNumber, daysRemaining } from '../lib/dates'
import { computeStreaks } from '../lib/streaks'
import { fetchAllDayRecords, saveDayRecord } from '../lib/repository'

import { useScope } from '../components/MissionScope'

export function useMission(userId: string | null, date?: string) {
  const scope = useScope()
  const {today} = scope
  const range = useMemo(() => date ? missionFor(date) : scope.range, [date, scope.range])
  const [loaded, setLoaded] = useState('')
  const [records, setRecords] = useState<Map<string, DayRecord>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchAllDayRecords(userId, range)
      if (signal?.aborted) return
      setRecords(new Map(data))
    } catch (e: any) {
      if (!signal?.aborted) setError(e?.message ?? 'Failed to load data')
    } finally {
      if (!signal?.aborted) { setLoaded(range.name); setLoading(false) }
    }
  }, [userId, range])

  useEffect(() => {
    const controller = new AbortController()
    reload(controller.signal)
    return () => controller.abort()
  }, [reload])

  const save = useCallback(
    async (day: DayRecord) => {
      const saved = await saveDayRecord(userId, day)
      setRecords((prev) => {
        const next = new Map(prev)
        next.set(saved.date, saved)
        return next
      })
      return saved
    },
    [userId]
  )

  const allDates = useMemo(() => allMissionDates(range), [range])

  const overallStreak: StreakInfo = useMemo(() => {
    const statusByDate = new Map<string, Status>()
    for (const [date, rec] of records) statusByDate.set(date, rec.overallStatus)
    return computeStreaks(allDates, statusByDate, today)
  }, [records, allDates, today])

  const goalStreaks: Record<GoalKey, StreakInfo> = useMemo(() => {
    const result = {} as Record<GoalKey, StreakInfo>
    for (const goal of GOAL_ORDER) {
      const statusByDate = new Map<string, Status>()
      for (const [date, rec] of records) {
        const g = rec.goals[goal]
        if (g) statusByDate.set(date, g.status)
      }
      result[goal] = computeStreaks(allDates, statusByDate, today)
    }
    return result
  }, [records, allDates, today])

  const currentDay = today > range.end ? range.total : missionDayNumber(today)
  const remaining = today > range.end ? 0 : daysRemaining(today)

  return {
    records,
    loading: loading || loaded !== range.name,
    range,
    error,
    reload,
    save,
    allDates,
    today,
    currentDay,
    remaining,
    overallStreak,
    goalStreaks,
    months: range.months
  }
}
