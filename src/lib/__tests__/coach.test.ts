import { it, expect } from 'vitest'
import { advice } from '../coach'
import { period } from '../dates'
import { DayRecord, Status } from '../../types'
import messages from '../coachMessages.json'

const range = period(2027,1)
function rows(...statuses: Status[]) {
  const records = new Map<string, DayRecord>()
  statuses.forEach((overallStatus,i) => {
    const date = '2027-01-' + String(i+1).padStart(2,'0')
    records.set(date,{date,overallStatus,goals:{},get note(): string { throw Error('private') }})
  })
  return records
}
it('distinguishes rest, a setback, a win and partial progress without reading notes', () => {
  for (const [status,key] of [['yellow','rest'],['red','reset'],['green','win'],['blue','partial']] as const) {
    const lines = advice(rows(status),range,range.start,'gentle','saved')
    expect(lines[0]).toBe(messages.gentle[key])
    if (status === 'yellow') expect(lines.filter(Boolean)).toHaveLength(1)
  }
})
it('leaves empty days neutral and recognizes returning after a gap', () => {
  expect(advice(rows(),range,'2027-01-04','direct','daily')[0]).toBe(messages.direct.start)
  expect(advice(rows('green'),range,'2027-01-04','direct','daily')[0]).toBe(messages.direct.return)
})
it('compares only complete seven-day windows and excludes future records', () => {
  const data = rows('green','blue','yellow','red')
  expect(advice(data,range,range.start,'balanced','weekly')[0]).toContain('1 with')
  expect(advice(data,range,'2027-01-13','balanced','weekly')[0]).not.toContain('previous')
  expect(advice(data,range,'2027-01-14','balanced','weekly')[0]).toContain('previous seven had 2')
})
