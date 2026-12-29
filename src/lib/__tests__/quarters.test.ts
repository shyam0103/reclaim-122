import { expect, it } from 'vitest'
import { missionFor, period, missions, allMissionDates, missionDayNumber, todayIso, isWithinMission } from '../dates'
import { summary } from '../summary'
import { buildWeeklyBuckets } from '../weekly'
import { DayRecord } from '../../types'

it('keeps the legacy mission key and covers each subsequent year exactly once', () => {
  expect(missionFor('2026-12-31').name).toBe('RECLAIM 122')
  for (const year of [2027,2028,2100]) {
    const parts = missions(year)
    expect(parts.map(p => p.total)).toEqual([year === 2028 ? 91 : 90,91,92,92])
    expect(parts.flatMap(p => allMissionDates(p))).toEqual(allMissionDates(period(year)))
    for (const p of parts) {
      expect(missionDayNumber(p.start)).toBe(1)
      expect(missionDayNumber(p.end)).toBe(p.total)
      expect(missionFor(p.end)).toEqual(p)
      const weeks = buildWeeklyBuckets(new Map(),p.end,p)
      expect(weeks[weeks.length-1]?.endDate).toBe(p.end)
      expect(weeks.reduce((n,w) => n+w.total,0)).toBe(p.total)
    }
  }
})

it('uses local midnight and rejects invalid calendar dates', () => {
  expect(todayIso(new Date(2027,3,1,0,1))).toBe('2027-04-01')
  expect(isWithinMission('2027-02-29')).toBe(false)
  expect(isWithinMission('2028-02-29')).toBe(true)
})

it('resets quarterly streaks but carries annual streaks across quarters', () => {
  const rows = new Map<string,DayRecord>()
  for (const date of ['2026-12-31','2027-03-31','2027-04-01','2027-04-02']) {
    rows.set(date,{date, note:null, overallStatus:'green',goals:{
      pm:{goal:'pm',status:'green',excuseReason:null,pm:{meaningfulProgress:'done',applicationCount:3}}
    }})
  }
  const annual = summary(rows,period(2027),'2027-04-01')
  expect(annual.streak.current).toBe(2)
  expect(annual.applications).toBe(6)
  expect(summary(rows,period(2027,2),'2027-04-01').streak.current).toBe(1)
})
