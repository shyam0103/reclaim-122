import { DayRecord } from '../types'
import { Period, allMissionDates } from './dates'
import { computeStreaks } from './streaks'

export function summary(records: Map<string, DayRecord>, range: Period, today: string) {
  const dates = allMissionDates(range).filter(d => d <= today)
  const streak = computeStreaks(dates, new Map(dates.map(d =>
    [d, records.get(d)?.overallStatus ?? 'not_recorded'])), today)
  let workouts = 0, applications = 0, minutes = 0
  for (const date of dates) {
    const goals = records.get(date)?.goals
    if (goals?.fitness?.fitness?.workoutDone) workouts++
    applications += goals?.pm?.pm?.applicationCount ?? 0
    minutes += goals?.python?.python?.learningMinutes ?? 0
  }
  return {streak, workouts, applications, minutes, elapsed: dates.length}
}
