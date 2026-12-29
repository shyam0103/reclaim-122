import messages from './coachMessages.json'
import { DayRecord, GOAL_META, GOAL_ORDER } from '../types'
import { addDays, Period } from './dates'

export type Style = keyof typeof messages
export type View = 'daily' | 'saved' | 'weekly' | 'recap'
const actions = {
  discipline: 'Write down one commitment you can keep.',
  fitness: 'Set aside a little time for movement you enjoy.',
  pm: 'Save one promising role or revise one application.',
  python: 'Try one small Python exercise for five minutes.'
}

export function advice(records: Map<string, DayRecord>, range: Period, today: string, style: Style, view: View) {
  const end = today < range.end ? today : range.end
  const recent = (offset: number) => Array.from({length: 7}, (_, i) => addDays(end,-i-offset))
    .filter(d => d >= range.start)
  const dates = recent(0)
  const status = (d: string) => records.get(d)?.overallStatus ?? 'not_recorded'
  const count = (days: string[]) => days.filter(d => ['green','blue'].includes(status(d))).length
  const scores = GOAL_ORDER.map(goal => {
    const entries = dates.map(d => records.get(d)?.goals[goal]?.status)
    return {goal, wins: entries.filter(s => s === 'green' || s === 'blue').length,
      misses: entries.filter(s => s === 'red').length, latest: entries[0]}
  })
  const best = [...scores].sort((a,b) => b.wins-a.wins)[0]
  const focus = scores.filter(s => !s.latest || s.latest === 'red')
    .sort((a,b) => b.misses-a.misses || a.wins-b.wins)[0]
  const progress = best.wins ? GOAL_META[best.goal].label + ' had ' + best.wins +
    (best.wins === 1 ? ' day' : ' days') + ' of progress in this stretch.' : ''
  if (view === 'weekly') {
    const last = recent(7)
    const comparison = last.length === 7 ? ' The previous seven had ' + count(last) + '.' : ''
    const note = dates.length === 7 ? 'Last seven days' : 'First ' + dates.length + (dates.length === 1 ? ' day' : ' days')
    return [note + ' · ' + count(dates) + ' with full or partial progress.' + comparison,
      progress || 'Unrecorded dates are left open.', today <= range.end && focus && status(end) !== 'yellow' ? actions[focus.goal] : '']
  }
  if (view === 'recap') {
    const totals = GOAL_ORDER.map(goal => ({goal, days: [...records.values()].filter(r =>
      ['green','blue'].includes(r.goals[goal]?.status ?? '')).length})).sort((a,b) => b.days-a.days)
    return [totals[0].days ? GOAL_META[totals[0].goal].label + ' stood out with ' + totals[0].days +
      ' days of progress. What helped you show up?' : messages[style].start]
  }
  const current = status(end)
  const gap = dates.length >= 3 && dates.slice(0,3).every(d => status(d) === 'not_recorded')
  const returning = dates.length >= 4 && dates.slice(1,4).every(d => status(d) === 'not_recorded')
  const key = current === 'yellow' ? 'rest' : current === 'red' ? 'reset' :
    current === 'blue' ? 'partial' : current === 'green' ? returning ? 'return' : 'win' :
    gap && [...records.keys()].some(d => d < dates[2] && status(d) !== 'not_recorded') ? 'return' :
    status(addDays(end,-1)) === 'red' ? 'reset' : 'start'
  const detail = current === 'red' ? scores.find(s => s.latest === 'red') : focus
  const tip = key !== 'rest' && detail && (current === 'not_recorded' || current === 'red')
    ? (current === 'red' ? 'Next time · ' : '') + actions[detail.goal] : ''
  return [messages[style][key], view === 'daily' && key !== 'rest' ? progress : '', tip]
}
