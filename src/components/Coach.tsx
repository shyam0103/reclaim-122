import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { advice, Style, View } from '../lib/coach'
import { DayRecord } from '../types'
import { Period } from '../lib/dates'
import { Segmented } from './Segmented'
import { Card } from './Card'

function preference() {
  const value = localStorage.getItem('reclaim.coach')
  return value === 'off' || value === 'direct' || value === 'gentle' ? value : 'balanced'
}

export function CoachSettings() {
  const [style, setStyle] = useState<Style | 'off'>(preference)
  return <Card>
    <h2 className="text-sm font-medium mb-3">Reclaim Coach</h2>
    <Segmented<Style | 'off'> options={[{value:'gentle',label:'Gentle'}, {value:'balanced',label:'Balanced'},
      {value:'direct',label:'Direct'}, {value:'off',label:'Off'}]} value={style}
      onChange={v => {localStorage.setItem('reclaim.coach',v); setStyle(v)}} />
    <p className="mt-3 text-xs text-muted dark:text-muted-dark">Personalized on this device. Your notes and check-ins are never sent to an AI service.</p>
  </Card>
}

export function Coach({data, view}: {data: {records: Map<string, DayRecord>, range: Period, today: string}, view: View}) {
  const style = preference()
  if (style === 'off' || (view === 'daily' && data.today > data.range.end)) return null
  const lines = advice(data.records, data.range, data.today, style, view)
  return <aside role="status" className="my-4 rounded-card border border-status-blue/20 bg-status-blue/10 px-4 py-3 text-sm">
    <h2 className="flex items-center gap-2 text-xs font-semibold mb-2">
      <Sparkles size={15} className="text-status-blue" />
      {view === 'weekly' ? 'Weekly reflection' : 'Reclaim Coach'}
    </h2>
    {lines.map((line,i) => line && <p key={i} className="mt-1 leading-relaxed">{line}</p>)}
  </aside>
}
