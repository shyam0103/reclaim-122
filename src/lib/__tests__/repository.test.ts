import { it, expect, vi, afterEach } from 'vitest'
import { fetchAllDayRecords, saveDayRecord } from '../repository'
import { period } from '../dates'

const from = vi.hoisted(() => vi.fn())
vi.mock('../supabase', () => ({ DEMO_MODE: false, supabase: { from } }))

function mockDatabase() {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2027,3,15))
  const legacy = {id:'original', name:'RECLAIM 122', user_id:'owner', start_date:'2026-09-01',end_date:'2026-12-31'}
  const missions = [legacy]
  const days: Record<string,string>[] = []
  from.mockImplementation((table: string) => {
    const query = {
      select: () => query, limit: () => query, order: () => query,
      eq: (field: string, value: string) => {filters[field] = value; return query},
      maybeSingle: () => ({data:missions.find(m => m.name === filters.name && m.user_id === filters.user_id)}),
      insert: (row: typeof legacy) => {
        expect(table).toBe('missions')
        missions.push({...row,id:'new'})
        return query
      },
      upsert: (row: Record<string,string>) => {
        expect(table).toBe('day_records')
        days.push(row)
        return query
      },
      single: () => ({data:{id:'new'}})
    }
    const filters: Record<string,string> = {}
    return query
  })
  return {missions,days}
}
afterEach(() => { vi.useRealTimers(); from.mockReset() })

it('browses empty quarters without creating anything, then routes writes by date', async () => {
  const {missions,days} = mockDatabase()
  await fetchAllDayRecords('owner',period(2027))
  expect(missions).toHaveLength(1)
  const original = {...missions[0]}
  for (const date of ['2027-04-01','2026-12-31','2027-04-02']) {
    await saveDayRecord('owner',{date,note:'example',goals:{},overallStatus:'not_recorded'})
  }
  expect(missions).toHaveLength(2)
  expect(missions[0]).toEqual(original)
  expect(missions[1].name).toBe('RECLAIM 122 2027 Q2')
  expect(days.map(d => d.mission_id)).toEqual(['new','original','new'])
})

it('refuses to write to a mismatched legacy mission or a future day', async () => {
  const {missions,days} = mockDatabase()
  missions[0].end_date = '2026-12-30'
  for (const date of ['2026-12-31','2027-05-01']) {
    await expect(saveDayRecord('owner',{date,note:null,goals:{},overallStatus:'not_recorded'})).rejects.toThrow()
  }
  expect(days).toHaveLength(0)
})
