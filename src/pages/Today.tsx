import { Coach } from '../components/Coach'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useScope } from '../components/MissionScope'
import { useMission } from '../hooks/useMission'
import { DayRecord, ExcuseReason, GoalRecord, Status } from '../types'
import { Segmented } from '../components/Segmented'
import { Card } from '../components/Card'
import { StatusDot } from '../components/StatusDot'
import { disciplineAutoStatus, fitnessAutoStatus, progressAutoStatus } from '../lib/status'
import { todayIso, missionDayNumber, isWithinMission } from '../lib/dates'
import { STATUS_LABEL } from '../lib/statusUi'

const EXCUSE_OPTIONS: Array<{ value: ExcuseReason; label: string }> = [
  { value: 'travel', label: 'Travel' },
  { value: 'illness', label: 'Illness' },
  { value: 'family', label: 'Family' },
  { value: 'work', label: 'Work' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'other', label: 'Other' }
]

type Override = 'auto' | 'blue' | 'yellow'

interface GoalDraft {
  answered: boolean
  override: Override
  excuseReason: ExcuseReason
  // discipline
  commitmentMet: boolean | null
  // fitness
  workoutDone: boolean
  steps: string
  weight: string
  // pm / python shared shape
  progress: 'done' | 'partial' | 'not_done'
  applicationCount: string
  learningMinutes: string
}

function emptyDraft(): GoalDraft {
  return {
    answered: false,
    override: 'auto',
    excuseReason: 'other',
    commitmentMet: null,
    workoutDone: false,
    steps: '',
    weight: '',
    progress: 'not_done',
    applicationCount: '',
    learningMinutes: ''
  }
}

function draftFromRecord(g: GoalRecord | undefined): GoalDraft {
  const d = emptyDraft()
  if (!g) return d
  d.answered = true
  d.override = g.status === 'yellow' ? 'yellow' : g.status === 'blue' ? 'blue' : 'auto'
  d.excuseReason = g.excuseReason ?? 'other'
  d.commitmentMet = g.disciplineMet ?? null
  if (g.fitness) {
    d.workoutDone = g.fitness.workoutDone
    d.steps = g.fitness.steps?.toString() ?? ''
    d.weight = g.fitness.weight?.toString() ?? ''
  }
  if (g.pm) {
    d.progress = g.pm.meaningfulProgress
    d.applicationCount = g.pm.applicationCount ? g.pm.applicationCount.toString() : ''
  }
  if (g.python) {
    d.progress = g.python.meaningfulProgress
    d.learningMinutes = g.python.learningMinutes ? g.python.learningMinutes.toString() : ''
  }
  return d
}

export function Today({ userId }: { userId: string | null }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { today } = useScope()
  // Keep an in-progress check-in tied to its original date across midnight.
  const [draftDate, setDraftDate] = useState<string>()
  const date = params.get('date') ?? draftDate ?? today
  const m = useMission(userId, date)
  const [saveError, setSaveError] = useState(false)
  const dayNumber = missionDayNumber(date)

  const [discipline, setDiscipline] = useState<GoalDraft>(emptyDraft())
  const [fitness, setFitness] = useState<GoalDraft>(emptyDraft())
  const [pm, setPm] = useState<GoalDraft>(emptyDraft())
  const [python, setPython] = useState<GoalDraft>(emptyDraft())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const rec = m.records.get(date)
    setDiscipline(draftFromRecord(rec?.goals.discipline))
    setFitness(draftFromRecord(rec?.goals.fitness))
    setPm(draftFromRecord(rec?.goals.pm))
    setPython(draftFromRecord(rec?.goals.python))
    setNote(rec?.note ?? '')
    setSaved(false)
    setSaveError(false)
    setDraftDate(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, m.loading])

  function resolveStatus(draft: GoalDraft, auto: 'green' | 'red' | null): Status {
    if (draft.override === 'yellow') return 'yellow'
    if (draft.override === 'blue') return 'blue'
    return auto ?? 'red'
  }

  const disciplineAuto = discipline.commitmentMet === null ? null : disciplineAutoStatus(discipline.commitmentMet)
  const fitnessAuto = fitnessAutoStatus(fitness.workoutDone)
  const pmAuto = progressAutoStatus(pm.progress)
  const pythonAuto = progressAutoStatus(python.progress)

  const disciplineStatus = resolveStatus(discipline, disciplineAuto)
  const fitnessStatus = resolveStatus(fitness, fitnessAuto)
  const pmStatus = resolveStatus(pm, pmAuto)
  const pythonStatus = resolveStatus(python, pythonAuto)

  const withinMission = isWithinMission(date)
  const isFuture = date > todayIso()

  async function handleSave() {
    setSaveError(false)
    setSaved(false)
    setSaving(true)
    const goals: DayRecord['goals'] = {}

    if (discipline.commitmentMet !== null || discipline.override !== 'auto') {
      goals.discipline = {
        goal: 'discipline',
        status: disciplineStatus,
        excuseReason: discipline.override === 'yellow' ? discipline.excuseReason : null,
        disciplineMet: discipline.commitmentMet
      }
    }
    if (fitness.answered || fitness.steps || fitness.weight || fitness.override !== 'auto') {
      goals.fitness = {
        goal: 'fitness',
        status: fitnessStatus,
        excuseReason: fitness.override === 'yellow' ? fitness.excuseReason : null,
        fitness: {
          workoutDone: fitness.workoutDone,
          steps: fitness.steps ? Number(fitness.steps) : null,
          weight: fitness.weight ? Number(fitness.weight) : null
        }
      }
    }
    if (pm.answered || pm.applicationCount || pm.override !== 'auto') {
      goals.pm = {
        goal: 'pm',
        status: pmStatus,
        excuseReason: pm.override === 'yellow' ? pm.excuseReason : null,
        pm: { meaningfulProgress: pm.progress, applicationCount: pm.applicationCount ? Number(pm.applicationCount) : 0 }
      }
    }
    if (python.answered || python.learningMinutes || python.override !== 'auto') {
      goals.python = {
        goal: 'python',
        status: pythonStatus,
        excuseReason: python.override === 'yellow' ? python.excuseReason : null,
        python: {
          meaningfulProgress: python.progress,
          learningMinutes: python.learningMinutes ? Number(python.learningMinutes) : 0
        }
      }
    }

    try {
      await m.save({ date, overallStatus: 'not_recorded', note: note || null, goals })
      setDraftDate(undefined)
      setSaved(true)
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  if (!withinMission) {
    return <CenteredNote text="Choose a valid date from September 1, 2026 onward." />
  }
  if (isFuture) {
    return <CenteredNote text="You can't check in for a future day yet." />
  }
  if (m.error) return <CenteredNote text={m.error} />
  if (m.loading) return <CenteredNote text="Loading…" />

  return (
    <div className="px-5 pt-6 pb-32 max-w-md mx-auto">
      <h1 className="text-xl font-semibold tracking-tight">{date === todayIso() ? 'Today' : date}</h1>
      {dayNumber && <p className="text-sm text-muted dark:text-muted-dark mt-0.5">{m.range.label} · {m.range.year} · Day {dayNumber} of {m.range.total}</p>}

      <div className="flex flex-col gap-4 mt-6"
        onChange={() => {setDraftDate(date); setSaved(false)}}
        onClick={e => {
          if ((e.target as HTMLElement).closest('button')) {setDraftDate(date); setSaved(false)}
        }}>
        {/* Discipline */}
        <Card>
          <SectionHeader title="Discipline" status={disciplineAuto || discipline.override !== 'auto' ? disciplineStatus : 'not_recorded'} />
          <Segmented
            options={[
              { value: 'yes', label: 'Kept my commitment' },
              { value: 'no', label: 'Missed today' }
            ]}
            value={discipline.commitmentMet === null ? '' : discipline.commitmentMet ? 'yes' : 'no'}
            onChange={(v) => setDiscipline((d) => ({ ...d, commitmentMet: v === 'yes' }))}
          />
          <p className="text-xs text-muted dark:text-muted-dark mt-2">
            Did you follow the commitment you set for yourself?
          </p>
          <ExcuseControls draft={discipline} setDraft={setDiscipline} />
        </Card>

        {/* Fitness */}
        <Card>
          <SectionHeader title="Fitness" status={fitness.answered || fitness.steps || fitness.weight || fitness.override !== 'auto' ? fitnessStatus : 'not_recorded'} />
          <Segmented
            options={[
              { value: 'done', label: 'Workout done' },
              { value: 'not', label: 'Not done' }
            ]}
            value={!fitness.answered ? '' : fitness.workoutDone ? 'done' : 'not'}
            onChange={(v) => setFitness((d) => ({ ...d, answered: true, workoutDone: v === 'done' }))}
          />
          <div className="grid grid-cols-2 gap-2 mt-3">
            <NumberField label="Steps (optional)" value={fitness.steps} onChange={(v) => setFitness((d) => ({ ...d, steps: v }))} />
            <NumberField label="Weight (optional)" value={fitness.weight} onChange={(v) => setFitness((d) => ({ ...d, weight: v }))} />
          </div>
          <ExcuseControls draft={fitness} setDraft={setFitness} />
        </Card>

        {/* PM */}
        <Card>
          <SectionHeader title="Product Management" status={pm.answered || pm.applicationCount || pm.override !== 'auto' ? pmStatus : 'not_recorded'} />
          <Segmented
            options={[
              { value: 'done', label: 'Done' },
              { value: 'partial', label: 'Partial' },
              { value: 'not_done', label: 'Not done' }
            ]}
            value={pm.answered ? pm.progress : ''}
            onChange={(v) => setPm((d) => ({ ...d, answered: true, progress: v as GoalDraft['progress'] }))}
          />
          <div className="mt-3">
            <NumberField label="Applications submitted" value={pm.applicationCount} onChange={(v) => setPm((d) => ({ ...d, applicationCount: v }))} />
          </div>
          <ExcuseControls draft={pm} setDraft={setPm} />
        </Card>

        {/* Python */}
        <Card>
          <SectionHeader title="Python" status={python.answered || python.learningMinutes || python.override !== 'auto' ? pythonStatus : 'not_recorded'} />
          <Segmented
            options={[
              { value: 'done', label: 'Done' },
              { value: 'partial', label: 'Partial' },
              { value: 'not_done', label: 'Not done' }
            ]}
            value={python.answered ? python.progress : ''}
            onChange={(v) => setPython((d) => ({ ...d, answered: true, progress: v as GoalDraft['progress'] }))}
          />
          <div className="mt-3">
            <NumberField label="Learning minutes" value={python.learningMinutes} onChange={(v) => setPython((d) => ({ ...d, learningMinutes: v }))} />
          </div>
          <ExcuseControls draft={python} setDraft={setPython} />
        </Card>

        {/* Note */}
        <Card>
          <p className="text-sm font-medium mb-2">Note (optional)</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Anything worth remembering about today"
            className="w-full resize-none rounded-xl bg-line/40 dark:bg-line-dark/40 px-3 py-2 text-sm outline-none"
          />
        </Card>
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="mt-6 w-full rounded-full bg-surface dark:bg-surface-dark
           border border-line dark:border-line-dark
           text-ink dark:text-ink-dark
           shadow-soft dark:shadow-soft-dark
           py-3.5 text-sm font-medium
           active:scale-[0.98] transition-transform disabled:opacity-60"
      >
        {saving ? 'Saving…' : saved ? 'Saved ✓  Save again' : 'Save day'}
      </button>
      {saveError && <p role="alert" className="mt-3 text-sm">Save incomplete. Your entries are still here. Please retry.</p>}
      {saved && date === today && <Coach view="saved" data={m} />}
      {saved && (
        <button onClick={() => navigate('/')} className="mt-3 w-full text-center text-sm text-status-blue font-medium">
          Back to home
        </button>
      )}
    </div>
  )
}

function SectionHeader({ title, status }: { title: string; status: Status }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <p className="text-sm font-medium">{title}</p>
      <div className="flex items-center gap-1.5">
        <StatusDot status={status} size="sm" />
        <span className="text-xs text-muted dark:text-muted-dark">{STATUS_LABEL[status]}</span>
      </div>
    </div>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted dark:text-muted-dark">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl bg-line/40 dark:bg-line-dark/40 px-3 py-2 text-sm outline-none"
      />
    </label>
  )
}

function ExcuseControls({ draft, setDraft }: { draft: GoalDraft; setDraft: (fn: (d: GoalDraft) => GoalDraft) => void }) {
  return (
    <div className="mt-3 pt-3 border-t border-line dark:border-line-dark flex flex-col gap-2">
      <div className="flex gap-2">
        <ToggleChip
          active={draft.override === 'blue'}
          label="Mark partial (Blue)"
          onClick={() => setDraft((d) => ({ ...d, override: d.override === 'blue' ? 'auto' : 'blue' }))}
        />
        <ToggleChip
          active={draft.override === 'yellow'}
          label="Mark excused (Yellow)"
          onClick={() => setDraft((d) => ({ ...d, override: d.override === 'yellow' ? 'auto' : 'yellow' }))}
        />
      </div>
      {draft.override === 'yellow' && (
        <div className="flex flex-wrap gap-1.5 mt-1">
          {EXCUSE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setDraft((d) => ({ ...d, excuseReason: opt.value }))}
              className={`text-xs px-2.5 py-1 rounded-full border ${
                draft.excuseReason === opt.value
                  ? 'bg-status-yellow/15 border-status-yellow text-status-yellow'
                  : 'border-line dark:border-line-dark text-muted dark:text-muted-dark'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ToggleChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-3 py-1.5 rounded-full border font-medium ${
        active ? 'bg-ink dark:bg-ink-dark text-paper dark:text-paper-dark border-transparent' : 'border-line dark:border-line-dark text-muted dark:text-muted-dark'
      }`}
    >
      {label}
    </button>
  )
}

function CenteredNote({ text }: { text: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <p className="text-sm text-muted dark:text-muted-dark text-center">{text}</p>
    </div>
  )
}
