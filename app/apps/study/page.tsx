'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import IvenModule from '@/components/iven/IvenModule'
import { easternDateStr, todayEastern } from '@/lib/dates'
import { activeCourses, courseLookup, daysBetween, READINESS_COLOR } from '@/lib/study/courses'
import { dueSoon, formatWhen, hasClosed, isOpen } from '@/lib/study/assignments'
import { loadStudy, updateAssignment, withDoneAt, type StudyData } from '@/lib/study/supabase'
import TodayTab from '@/components/study/TodayTab'
import AssignmentsTab, { draftToRow, type AssignmentDraft } from '@/components/study/AssignmentsTab'
import CoursesTab from '@/components/study/CoursesTab'
import TopicsTab from '@/components/study/TopicsTab'
import MissesTab from '@/components/study/MissesTab'
import { needsAnswer } from '@/components/study/ObjectiveCard'
import { card } from '@/components/study/ui'
import type { StudyAssignment, StudyError, StudyObjective } from '@/types/study'

type Tab = 'today' | 'assignments' | 'courses' | 'topics' | 'misses'
const TABS: Tab[] = ['today', 'assignments', 'courses', 'topics', 'misses']

const EMPTY: StudyData = { courses: [], assignments: [], topics: [], objectives: [], checks: [], errors: [] }

export default function StudyPage() {
  const supabase = useMemo(() => createClient(), [])
  const [userId, setUserId] = useState<string | null>(null)
  const [data, setData] = useState<StudyData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [missFailure, setMissFailure] = useState<string | null>(null)
  const [tab, setTabState] = useState<Tab>('today')
  const [today, setToday] = useState(todayEastern())
  const [now, setNow] = useState(() => new Date())

  const setTab = useCallback((t: Tab) => {
    setTabState(t)
    const url = new URL(window.location.href)
    if (t === 'today') url.searchParams.delete('tab')
    else url.searchParams.set('tab', t)
    window.history.replaceState(null, '', url)
  }, [])

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as Tab | null
    if (t && TABS.includes(t)) setTabState(t)
  }, [])

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) {
      setLoadError('Not signed in.')
      setLoading(false)
      return
    }
    setUserId(auth.user.id)
    try {
      setData(await loadStudy(supabase))
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e))
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  // A tab left open overnight must roll to the new day, and one left open
  // while work was logged on another device (or by Claude) must pick it up.
  useEffect(() => {
    const tick = () => {
      setToday(todayEastern())
      setNow(new Date())
    }
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      tick()
      load()
    }
    const id = setInterval(tick, 60_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load])

  const courses = useMemo(() => activeCourses(data.courses), [data.courses])
  const courseOf = useMemo(() => courseLookup(data.courses), [data.courses])
  const activeSlugs = useMemo(() => new Set(courses.map(c => c.slug)), [courses])
  const assignments = useMemo(() => data.assignments.filter(a => activeSlugs.has(a.course)), [data.assignments, activeSlugs])
  const objectives = useMemo(() => data.objectives.filter(o => activeSlugs.has(o.course)), [data.objectives, activeSlugs])
  const topics = useMemo(() => data.topics.filter(t => activeSlugs.has(t.course)), [data.topics, activeSlugs])
  const soon = useMemo(() => dueSoon(assignments, now), [assignments, now])
  const openErrors = data.errors.filter(e => !e.resolved_at)
  const nextExam = useMemo(
    () => assignments.filter(a => a.kind === 'exam' && isOpen(a) && a.due_at && !hasClosed(a, now)).sort((a, b) => a.due_at!.localeCompare(b.due_at!))[0],
    [assignments, now]
  )

  const patchLocal = useCallback(<K extends keyof StudyData>(key: K, fn: (rows: StudyData[K]) => StudyData[K]) => {
    setData(prev => ({ ...prev, [key]: fn(prev[key]) }))
  }, [])

  // --- assignments ---
  const setAssignment = useCallback(
    async (a: StudyAssignment, patch: Partial<StudyAssignment>) => {
      const full = withDoneAt(patch)
      patchLocal('assignments', rows => rows.map(x => (x.id === a.id ? { ...x, ...full } : x)))
      const { error } = await updateAssignment(supabase, a.id, patch)
      if (error) load()
    },
    [supabase, load, patchLocal]
  )
  const completeAssignment = useCallback(
    (a: StudyAssignment, earned: number | null) => setAssignment(a, { status: 'done', points_earned: earned }),
    [setAssignment]
  )
  const reopenAssignment = useCallback(
    (a: StudyAssignment) => setAssignment(a, { status: 'todo', points_earned: null }),
    [setAssignment]
  )
  const saveAssignment = useCallback(
    async (d: AssignmentDraft): Promise<boolean> => {
      if (!userId) return false
      const row = withDoneAt(draftToRow(d))
      if (d.id) {
        const prev = data.assignments.find(a => a.id === d.id)
        const keepDone = prev?.status === 'done' && row.status === 'done' ? { done_at: prev.done_at } : {}
        const { error } = await supabase.from('study_assignments').update({ ...row, ...keepDone }).eq('id', d.id)
        if (error) return false
      } else {
        const { error } = await supabase.from('study_assignments').insert({ ...row, user_id: userId })
        if (error) return false
      }
      await load()
      return true
    },
    [supabase, userId, data.assignments, load]
  )
  const deleteAssignment = useCallback(
    async (id: string) => {
      patchLocal('assignments', rows => rows.filter(a => a.id !== id))
      const { error } = await supabase.from('study_assignments').delete().eq('id', id)
      if (error) load()
    },
    [supabase, load, patchLocal]
  )

  // --- objectives and topic checks ---
  const patchObjective = useCallback(
    async (id: string, patch: Partial<StudyObjective>) => {
      patchLocal('objectives', rows => rows.map(o => (o.id === id ? { ...o, ...patch } : o)))
      const { error } = await supabase.from('study_objectives').update(patch).eq('id', id)
      if (error) load()
    },
    [supabase, load, patchLocal]
  )
  const recordCheck = useCallback(
    async (topicId: string, clean: boolean) => {
      if (!userId) return
      patchLocal('checks', rows => [
        ...rows.filter(c => !(c.topic_id === topicId && c.check_date === today)),
        { id: `local-${topicId}-${today}`, topic_id: topicId, check_date: today, clean },
      ])
      const { error } = await supabase
        .from('study_checks')
        .upsert({ user_id: userId, topic_id: topicId, check_date: today, clean }, { onConflict: 'topic_id,check_date' })
      if (error) load()
    },
    [supabase, userId, today, load, patchLocal]
  )
  const removeCheck = useCallback(
    async (topicId: string) => {
      patchLocal('checks', rows => rows.filter(c => !(c.topic_id === topicId && c.check_date === today)))
      const { error } = await supabase.from('study_checks').delete().eq('topic_id', topicId).eq('check_date', today)
      if (error) load()
    },
    [supabase, today, load, patchLocal]
  )
  const completeObjective = useCallback(
    async (o: StudyObjective, opts: { clean?: boolean; score?: number | null }) => {
      await patchObjective(o.id, { done_at: new Date().toISOString(), done_date: today, score: opts.score ?? null })
      if (o.topic_id && opts.clean !== undefined) await recordCheck(o.topic_id, opts.clean)
    },
    [patchObjective, recordCheck, today]
  )
  const toggleStep = useCallback(
    async (o: StudyObjective, index: number) => {
      const steps = o.steps.map((s, i) => (i === index ? { ...s, done: !s.done } : s))
      const allDone = steps.every(s => s.done)
      if (o.done_at && !allDone) {
        await patchObjective(o.id, { steps, done_at: null, done_date: null, score: null })
        return
      }
      await patchObjective(o.id, { steps })
      if (allDone && !o.done_at && !needsAnswer(o)) await completeObjective({ ...o, steps }, {})
    },
    [patchObjective, completeObjective]
  )

  // --- misses ---
  const addMiss = useCallback(
    async (entry: { course: string; topic_id: string | null; note: string }) => {
      if (!userId) return false
      setMissFailure(null)
      const { data: row, error } = await supabase.from('study_errors').insert({ ...entry, user_id: userId }).select('*').single()
      if (error || !row) {
        setMissFailure(`That entry didn't save${error ? `: ${error.message}` : ''}. It's back in the box, try again.`)
        load()
        return false
      }
      patchLocal('errors', rows => [row as StudyError, ...rows.filter(x => x.id !== row.id)])
      return true
    },
    [supabase, userId, load, patchLocal]
  )
  const saveMiss = useCallback(
    async (id: string, patch: { course: string; topic_id: string | null; note: string }) => {
      patchLocal('errors', rows => rows.map(x => (x.id === id ? { ...x, ...patch } : x)))
      setMissFailure(null)
      const { error } = await supabase.from('study_errors').update(patch).eq('id', id)
      if (error) {
        setMissFailure(`That edit didn't save: ${error.message}`)
        load()
      }
    },
    [supabase, load, patchLocal]
  )
  const resolveMiss = useCallback(
    async (e: StudyError) => {
      const resolved_at = e.resolved_at ? null : new Date().toISOString()
      patchLocal('errors', rows => rows.map(x => (x.id === e.id ? { ...x, resolved_at } : x)))
      const { error } = await supabase.from('study_errors').update({ resolved_at }).eq('id', e.id)
      if (error) {
        setMissFailure(`That change didn't save: ${error.message}`)
        load()
      }
    },
    [supabase, load, patchLocal]
  )
  const deleteMiss = useCallback(
    async (id: string) => {
      patchLocal('errors', rows => rows.filter(x => x.id !== id))
      const { error } = await supabase.from('study_errors').delete().eq('id', id)
      if (error) {
        setMissFailure(`That entry wasn't deleted: ${error.message}`)
        load()
      }
    },
    [supabase, load, patchLocal]
  )

  if (loading) {
    return (
      <IvenModule title="Study">
        <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--iven-soft)' }}>
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      </IvenModule>
    )
  }

  const openCount = assignments.filter(a => isOpen(a) && !hasClosed(a, now)).length
  const tabs: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'assignments', label: `Assignments${openCount ? ` (${openCount})` : ''}` },
    { id: 'courses', label: 'Courses' },
    { id: 'topics', label: 'Topics' },
    { id: 'misses', label: `Misses${openErrors.length ? ` (${openErrors.length})` : ''}` },
  ]

  return (
    <IvenModule title="Study">
      <div className="mx-auto w-full max-w-3xl">
        {loadError && (
          <div className="mb-4 px-4 py-3 text-sm" style={{ ...card, color: READINESS_COLOR.red }}>
            Couldn&apos;t load: {loadError}
          </div>
        )}

        {nextExam && (
          <div className="mb-6 p-4 flex flex-wrap items-baseline justify-between gap-2" style={{ ...card, borderLeft: `4px solid ${courseOf(nextExam.course).color}` }}>
            <div>
              <div className="tabular-nums text-[11px] font-semibold uppercase" style={{ color: 'var(--iven-muted)', letterSpacing: '0.06em' }}>Next exam</div>
              <div className="text-base font-semibold mt-0.5" style={{ color: 'var(--iven-text)' }}>
                {courseOf(nextExam.course).code} {nextExam.title}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--iven-soft)' }}>
                {nextExam.opens_at ? `Opens ${formatWhen(nextExam.opens_at)} · ` : ''}closes {formatWhen(nextExam.due_at!)}
              </div>
            </div>
            {(() => {
              const days = daysBetween(today, easternDateStr(new Date(nextExam.opens_at ?? nextExam.due_at!)))
              return (
                <div className="text-3xl font-bold tabular-nums" style={{ color: 'var(--iven-text)' }}>
                  {days > 0 ? days : 'Today'}
                  {days > 0 && <span className="text-sm font-medium ml-1.5" style={{ color: 'var(--iven-soft)' }}>{days === 1 ? 'day' : 'days'}</span>}
                </div>
              )
            })()}
          </div>
        )}

        <div className="flex gap-1 mb-5 overflow-x-auto" role="tablist" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
          {tabs.map(t => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="px-4 py-2.5 text-sm font-semibold -mb-px whitespace-nowrap"
              style={{
                color: tab === t.id ? 'var(--iven-text)' : 'var(--iven-soft)',
                borderBottom: `2px solid ${tab === t.id ? 'var(--iven-accent)' : 'transparent'}`,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <TodayTab
            today={today}
            courseOf={courseOf}
            objectives={objectives}
            dueSoon={soon}
            onCompleteAssignment={completeAssignment}
            onReopenAssignment={reopenAssignment}
            onToggleStep={toggleStep}
            onCompleteObjective={completeObjective}
            onPatchObjective={patchObjective}
          />
        )}
        {tab === 'assignments' && (
          <AssignmentsTab
            today={today}
            courses={courses}
            courseOf={courseOf}
            assignments={assignments}
            onCompleteAssignment={completeAssignment}
            onReopenAssignment={reopenAssignment}
            onSave={saveAssignment}
            onDelete={deleteAssignment}
          />
        )}
        {tab === 'courses' && <CoursesTab courses={courses} assignments={assignments} topics={topics} checks={data.checks} />}
        {tab === 'topics' && (
          <TopicsTab today={today} courseOf={courseOf} topics={topics} checks={data.checks} openErrors={openErrors} onClean={id => recordCheck(id, true)} onUnclean={removeCheck} />
        )}
        {tab === 'misses' && (
          <MissesTab
            courses={courses}
            courseOf={courseOf}
            topics={topics}
            errors={data.errors.filter(e => activeSlugs.has(e.course))}
            failure={missFailure}
            onAdd={addMiss}
            onSave={saveMiss}
            onResolve={resolveMiss}
            onDelete={deleteMiss}
          />
        )}
      </div>
    </IvenModule>
  )
}
