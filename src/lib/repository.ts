import { missionFor, missions, Period, isWithinMission, todayIso } from './dates'
import { supabase, DEMO_MODE } from './supabase'
import {
  DayRecord,
  ExcuseReason,
  GoalKey,
  GoalRecord,
  Status,

} from '../types'
import { getDemoDayRecords } from '../demo/syntheticData'
import { computeOverallStatus } from './status'

/**
 * Repository
 * ----------
 * The single place the UI talks to for reading/writing day + goal records.
 *
 * Demo mode:
 * - Uses synthetic in-memory data.
 * - Never touches Supabase.
 *
 * Private mode:
 * - Supabase is the source of truth.
 * - Reads parent/child tables separately rather than relying on nested
 *   PostgREST relationship responses.
 * - Every write checks for an error.
 */

/* -------------------------------------------------------------------------- */
/* In-memory demo state                                                       */
/* -------------------------------------------------------------------------- */

// Keep the deployed column name for private accounts only.
const disciplineColumn = import.meta.env.VITE_DEMO_MODE === 'true'
  ? 'discipline_met'
  : 'discipline_porn_free'

let demoStore: Map<string, DayRecord> | null = null

function getDemoStore(): Map<string, DayRecord> {
  if (!demoStore) {
    demoStore = new Map(getDemoDayRecords().map((day) => [day.date, day]))
  }

  return demoStore
}

// Keep V2's earliest-row rule for legacy accounts. Browsing never creates rows.
async function lookup(userId: string, range: Period) {
  const {data, error} = await supabase!.from('missions')
    .select('id, start_date, end_date')
    .eq('user_id', userId).eq('name', range.name)
    .order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (error) throw error
  if (data && (data.start_date !== range.start || data.end_date !== range.end)) {
    throw new Error('Mission dates differ from the saved mission. No changes made.')
  }
  return data?.id as string | undefined
}

async function ensureMissionId(userId: string, range: Period) {
  const existing = await lookup(userId, range)
  if (existing) return existing
  const {data, error} = await supabase!.from('missions').insert({
    user_id: userId, name: range.name, start_date: range.start, end_date: range.end,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
  }).select('id').single()
  if (error?.code === '23505') {
    const concurrent = await lookup(userId, range)
    if (concurrent) return concurrent
  }
  if (error) throw error
  return data!.id
}

export async function fetchAllDayRecords(userId: string | null, range: Period): Promise<Map<string, DayRecord>> {
  if (DEMO_MODE) {
    return new Map([...getDemoStore()].filter(([d]) => d >= range.start && d <= range.end))
  }
  if (!userId || !supabase) throw new Error('Sign in to load records.')
  const parts = range.quarter ? [range] : missions(range.year)
  const results = await Promise.all(parts.filter(p => p.start <= todayIso()).map(async p => {
    const id = await lookup(userId, p)
    return id ? fetchQuarter(userId, id, p) : new Map<string, DayRecord>()
  }))
  return new Map(results.flatMap(rows => [...rows]))
}

async function fetchQuarter(userId: string, missionId: string, range: Period) {
  if (!supabase) throw new Error('Supabase not configured')
  /* ------------------------------ Day records ----------------------------- */

  const {
    data: dayRows,
    error: dayError,
  } = await supabase
    .from('day_records')
    .select('id, date, overall_status, note, updated_at')
    .eq('mission_id', missionId)
    .gte('date', range.start).lte('date', range.end)
    .eq('user_id', userId)
    .order('date', { ascending: true })

  if (dayError) {
    throw dayError
  }

  const days = dayRows ?? []

  if (days.length === 0) {
    return new Map<string, DayRecord>()
  }

  const dayIds = days.map((day) => day.id)

  /* ------------------------------ Goal records ---------------------------- */

  const {
    data: goalRows,
    error: goalError,
  } = await supabase
    .from('goal_records')
    .select(
      `id, day_id, user_id, goal, status, discipline_met:${disciplineColumn}`,
    )
    .in('day_id', dayIds)
    .eq('user_id', userId)

  if (goalError) {
    throw goalError
  }

  const goals = goalRows ?? []

  /* ----------------------------- Child record IDs ------------------------- */

  const goalRecordIds = goals.map((goal) => goal.id)

  /*
   * If there are no goal records, we can still return the day records.
   * This is useful for NOT RECORDED / partially constructed days.
   */
  if (goalRecordIds.length === 0) {
    const emptyMap = new Map<string, DayRecord>()

    for (const day of days) {
      emptyMap.set(day.date, {
        date: day.date,
        overallStatus: day.overall_status as Status,
        note: day.note,
        goals: {},
        updatedAt: day.updated_at,
      })
    }

    return emptyMap
  }

  /* ----------------------------- Fitness data ----------------------------- */

  // Keep PostgREST request URLs bounded even for a full four-goal mission.
  async function childRows(table: string, fields: string, ids: string[]) {
    const batches = []
    for (let i = 0; i < ids.length; i += 100) {
      batches.push(supabase!.from(table).select(fields).in('goal_record_id', ids.slice(i, i+100)))
    }
    const rows = await Promise.all(batches)
    return rows.flatMap(({data, error}) => {
      if (error) throw error
      return data ?? []
    }) as unknown as Record<string, any>[]
  }
  const idsFor = (key: GoalKey) => goals.filter(g => g.goal === key).map(g => g.id)
  const [fitnessRows, pmRows, pythonRows, excuseRows] = await Promise.all([
    childRows('fitness_data', 'goal_record_id, workout_done, steps, weight', idsFor('fitness')),
    childRows('pm_data', 'goal_record_id, meaningful_progress, application_count', idsFor('pm')),
    childRows('python_data', 'goal_record_id, meaningful_progress, learning_minutes', idsFor('python')),
    childRows('excuse_data', 'goal_record_id, reason', goalRecordIds),
  ])
  const fitnessByGoalId = new Map(
    (fitnessRows ?? []).map((row) => [row.goal_record_id, row]),
  )

  const pmByGoalId = new Map(
    (pmRows ?? []).map((row) => [row.goal_record_id, row]),
  )

  const pythonByGoalId = new Map(
    (pythonRows ?? []).map((row) => [row.goal_record_id, row]),
  )

  const excuseByGoalId = new Map(
    (excuseRows ?? []).map((row) => [row.goal_record_id, row]),
  )

  /* ---------------------------- Goal lookup ------------------------------- */

  const goalsByDayId = new Map<string, GoalRecord[]>()

  for (const row of goals) {
    const goalKey = row.goal as GoalKey

    const record: GoalRecord = {
      goal: goalKey,
      status: row.status as Status,
      excuseReason:
        (excuseByGoalId.get(row.id)?.reason as ExcuseReason) ?? null,
      disciplineMet: row.discipline_met ?? null,
    }

    /* ---------------------------- Fitness ---------------------------- */

    if (goalKey === 'fitness') {
      const fitness = fitnessByGoalId.get(row.id)

      if (fitness) {
        record.fitness = {
          workoutDone: fitness.workout_done,
          steps: fitness.steps,
          weight: fitness.weight,
        }
      }
    }

    /* ------------------------------- PM ------------------------------ */

    if (goalKey === 'pm') {
      const pm = pmByGoalId.get(row.id)

      if (pm) {
        record.pm = {
          meaningfulProgress: pm.meaningful_progress,
          applicationCount: pm.application_count,
        }
      }
    }

    /* ----------------------------- Python ---------------------------- */

    if (goalKey === 'python') {
      const python = pythonByGoalId.get(row.id)

      if (python) {
        record.python = {
          meaningfulProgress: python.meaningful_progress,
          learningMinutes: python.learning_minutes,
        }
      }
    }

    const existing = goalsByDayId.get(row.day_id) ?? []
    existing.push(record)
    goalsByDayId.set(row.day_id, existing)
  }

  /* --------------------------- Assemble days ------------------------------ */

  const result = new Map<string, DayRecord>()

  for (const day of days) {
    const goalsForDay = goalsByDayId.get(day.id) ?? []

    const goals: DayRecord['goals'] = {}

    for (const goal of goalsForDay) {
      goals[goal.goal] = goal
    }

    result.set(day.date, {
      date: day.date,
      overallStatus: day.overall_status as Status,
      note: day.note,
      goals,
      updatedAt: day.updated_at,
    })
  }

  return result
}

/* -------------------------------------------------------------------------- */
/* Save                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Save a complete day record.
 *
 * The final overall status is ALWAYS recomputed from the goal records.
 */
export async function saveDayRecord(
  userId: string | null,
  day: DayRecord,
): Promise<DayRecord> {
  if (!isWithinMission(day.date) || day.date > todayIso()) throw new Error('Invalid check-in date')
  if (!DEMO_MODE && (!supabase || !userId)) throw new Error('Sign in to save.')
  const finalDay: DayRecord = {
    ...day,
    overallStatus: computeOverallStatus(day.goals),
  }

  /* ------------------------------ Demo mode ------------------------------- */

  if (DEMO_MODE || !supabase || !userId) {
    getDemoStore().set(finalDay.date, finalDay)
    return finalDay
  }

  const missionId = await ensureMissionId(userId, missionFor(day.date))

  /* ------------------------------ Day record ------------------------------ */

  const {
    data: dayRow,
    error: dayError,
  } = await supabase
    .from('day_records')
    .upsert(
      {
        mission_id: missionId,
        user_id: userId,
        date: finalDay.date,
        overall_status: finalDay.overallStatus,
        note: finalDay.note ?? null,
      },
      {
        onConflict: 'mission_id,date',
      },
    )
    .select('id')
    .single()

  if (dayError) {
    throw dayError
  }

  if (!dayRow?.id) {
    throw new Error('Supabase did not return a day record ID.')
  }

  const dayId = dayRow.id

  /* ------------------------------ Goal records ---------------------------- */

  for (const goalKey of Object.keys(finalDay.goals) as GoalKey[]) {
    const goal = finalDay.goals[goalKey]

    if (!goal) {
      continue
    }

    const {
      data: goalRow,
      error: goalError,
    } = await supabase
      .from('goal_records')
      .upsert(
        {
          day_id: dayId,
          user_id: userId,
          goal: goalKey,
          status: goal.status,
          [disciplineColumn]:
            goal.disciplineMet ?? null,
        },
        {
          onConflict: 'day_id,goal',
        },
      )
      .select('id')
      .single()

    if (goalError) {
      throw goalError
    }

    if (!goalRow?.id) {
      throw new Error(
        `Supabase did not return a goal record ID for ${goalKey}.`,
      )
    }

    const goalRecordId = goalRow.id

    /* ------------------------------ Fitness ------------------------------- */

    if (goalKey === 'fitness') {
      if (goal.fitness) {
        const { error: fitnessError } = await supabase
          .from('fitness_data')
          .upsert(
            {
              goal_record_id: goalRecordId,
              workout_done: goal.fitness.workoutDone,
              steps: goal.fitness.steps ?? null,
              weight: goal.fitness.weight ?? null,
            },
            {
              onConflict: 'goal_record_id',
            },
          )

        if (fitnessError) {
          throw fitnessError
        }
      } else {
        /*
         * If fitness data was removed while editing an existing day,
         * remove the old child row so a later reload cannot resurrect it.
         */
        const { error: deleteFitnessError } = await supabase
          .from('fitness_data')
          .delete()
          .eq('goal_record_id', goalRecordId)

        if (deleteFitnessError) {
          throw deleteFitnessError
        }
      }
    }

    /* -------------------------------- PM ---------------------------------- */

    if (goalKey === 'pm') {
      if (goal.pm) {
        const { error: pmError } = await supabase
          .from('pm_data')
          .upsert(
            {
              goal_record_id: goalRecordId,
              meaningful_progress: goal.pm.meaningfulProgress,
              application_count: goal.pm.applicationCount ?? 0,
            },
            {
              onConflict: 'goal_record_id',
            },
          )

        if (pmError) {
          throw pmError
        }
      } else {
        const { error: deletePmError } = await supabase
          .from('pm_data')
          .delete()
          .eq('goal_record_id', goalRecordId)

        if (deletePmError) {
          throw deletePmError
        }
      }
    }

    /* ------------------------------- Python ------------------------------- */

    if (goalKey === 'python') {
      if (goal.python) {
        const { error: pythonError } = await supabase
          .from('python_data')
          .upsert(
            {
              goal_record_id: goalRecordId,
              meaningful_progress: goal.python.meaningfulProgress,
              learning_minutes: goal.python.learningMinutes ?? 0,
            },
            {
              onConflict: 'goal_record_id',
            },
          )

        if (pythonError) {
          throw pythonError
        }
      } else {
        const { error: deletePythonError } = await supabase
          .from('python_data')
          .delete()
          .eq('goal_record_id', goalRecordId)

        if (deletePythonError) {
          throw deletePythonError
        }
      }
    }

    /* ------------------------------- Excuse ------------------------------- */

    if (goal.excuseReason) {
      const { error: excuseError } = await supabase
        .from('excuse_data')
        .upsert(
          {
            goal_record_id: goalRecordId,
            reason: goal.excuseReason,
          },
          {
            onConflict: 'goal_record_id',
          },
        )

      if (excuseError) {
        throw excuseError
      }
    } else {
      const { error: deleteExcuseError } = await supabase
        .from('excuse_data')
        .delete()
        .eq('goal_record_id', goalRecordId)

      if (deleteExcuseError) {
        throw deleteExcuseError
      }
    }
  }

  return finalDay
}