'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import IvenModule from '@/components/iven/IvenModule'
import { Check, ChevronRight, ExternalLink, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { addDaysToDateStr, easternDateStr, todayEastern } from '@/lib/dates'
import {
  COURSES, COURSE_BY_ID, READINESS_COLOR, READINESS_LABEL, READY_DAYS,
  daysUntil, examIsOver, readinessOf,
} from '@/lib/study/courses'
import type {
  CourseId, StudyCheck, StudyError, StudyObjective, StudyTopic,
} from '@/types/study'

type Tab = 'today' | 'topics' | 'errors'
type ErrorDraft = { id: string; course: CourseId; topic_id: string; note: string }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()
  return `${WEEKDAYS[dow]} ${MONTHS[m - 1]} ${d}`
}

function minutesLabel(mins: number) {
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

// Topic and exam objectives finish with one answer (clean? / score), asked
// whenever every step is ticked, so a reload mid-answer can't strand a card.
function needsAnswer(o: StudyObjective) {
  return o.kind === 'exam' || (o.kind === 'topic' && !!o.topic_id)
}

const card: React.CSSProperties = {
  background: 'var(--iven-surface)',
  border: '1px solid var(--iven-grid)',
  borderRadius: 14,
}
const label: React.CSSProperties = {
  color: 'var(--iven-muted)',
  letterSpacing: '2px',
}

export default function StudyPage() {
  const supabase = useMemo(() => createClient(), [])
  const [userId, setUserId] = useState<string | null>(null)
  const [topics, setTopics] = useState<StudyTopic[]>([])
  const [objectives, setObjectives] = useState<StudyObjective[]>([])
  const [checks, setChecks] = useState<StudyCheck[]>([])
  const [errors, setErrors] = useState<StudyError[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('today')
  const [today, setToday] = useState(todayEastern())
  const [courseFilter, setCourseFilter] = useState<CourseId | 'all'>('all')
  // Keyed by objective id: two exam cards can be asking for a score at once.
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({})
  const [errCourse, setErrCourse] = useState<CourseId>('phys272')
  const [errTopic, setErrTopic] = useState('')
  const [errNote, setErrNote] = useState('')
  const [errFailure, setErrFailure] = useState<string | null>(null)
  const [errDraft, setErrDraft] = useState<ErrorDraft | null>(null)

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) {
      setLoadError('Not signed in.')
      setLoading(false)
      return
    }
    setUserId(auth.user.id)
    const [t, o, c, e] = await Promise.all([
      supabase.from('study_topics').select('*').order('sort'),
      supabase.from('study_objectives').select('*').order('plan_date').order('sort'),
      supabase.from('study_checks').select('*'),
      supabase.from('study_errors').select('*').order('created_at', { ascending: false }),
    ])
    const failed = t.error ?? o.error ?? c.error ?? e.error
    if (failed) {
      setLoadError(failed.message)
    } else {
      setLoadError(null)
      setTopics((t.data ?? []) as StudyTopic[])
      setObjectives((o.data ?? []) as StudyObjective[])
      setChecks((c.data ?? []) as StudyCheck[])
      setErrors((e.data ?? []) as StudyError[])
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  // A tab left open overnight must roll to the new day's list, and one left
  // open while entries were logged on another device must pick them up.
  useEffect(() => {
    const tick = () => setToday(todayEastern())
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

  const topicById = useMemo(() => new Map(topics.map(t => [t.id, t])), [topics])

  const todayList = useMemo(
    // Work left over from an exam that has happened isn't work any more.
    () =>
      objectives.filter(o =>
        o.done_at ? o.done_date === today : o.plan_date <= today && !examIsOver(o.course)
      ),
    [objectives, today]
  )
  const shownToday = useMemo(
    () => (courseFilter === 'all' ? todayList : todayList.filter(o => o.course === courseFilter)),
    [todayList, courseFilter]
  )
  const upcoming = useMemo(() => {
    const future = objectives.filter(
      o => !o.done_at && o.plan_date > today && (courseFilter === 'all' || o.course === courseFilter)
    )
    const dates = Array.from(new Set(future.map(o => o.plan_date))).slice(0, 2)
    return dates.map(d => ({ date: d, items: future.filter(o => o.plan_date === d) }))
  }, [objectives, today, courseFilter])
  const filterCourses = COURSES.filter(
    c => c.id === courseFilter || todayList.some(o => o.course === c.id)
  )

  const doneToday = shownToday.filter(o => o.done_at).length
  const minutesLeft = shownToday.filter(o => !o.done_at).reduce((sum, o) => sum + o.minutes, 0)
  const openErrors = errors.filter(e => !e.resolved_at)

  const patchObjective = useCallback(
    async (id: string, patch: Partial<StudyObjective>) => {
      setObjectives(prev => prev.map(o => (o.id === id ? { ...o, ...patch } : o)))
      const { error } = await supabase.from('study_objectives').update(patch).eq('id', id)
      if (error) load()
    },
    [supabase, load]
  )

  const recordCheck = useCallback(
    async (topicId: string, clean: boolean) => {
      if (!userId) return
      const row = { user_id: userId, topic_id: topicId, check_date: today, clean }
      setChecks(prev => [
        ...prev.filter(c => !(c.topic_id === topicId && c.check_date === today)),
        { id: `local-${topicId}-${today}`, topic_id: topicId, check_date: today, clean },
      ])
      const { error } = await supabase
        .from('study_checks')
        .upsert(row, { onConflict: 'topic_id,check_date' })
      if (error) load()
    },
    [supabase, userId, today, load]
  )

  const removeCheck = useCallback(
    async (topicId: string) => {
      setChecks(prev => prev.filter(c => !(c.topic_id === topicId && c.check_date === today)))
      const { error } = await supabase
        .from('study_checks')
        .delete()
        .eq('topic_id', topicId)
        .eq('check_date', today)
      if (error) load()
    },
    [supabase, today, load]
  )

  const complete = useCallback(
    async (o: StudyObjective, opts: { clean?: boolean; score?: number | null }) => {
      setScoreDrafts(prev => {
        const rest = { ...prev }
        delete rest[o.id]
        return rest
      })
      await patchObjective(o.id, {
        done_at: new Date().toISOString(),
        done_date: today,
        score: opts.score ?? null,
      })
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
      if (allDone && !o.done_at && !needsAnswer(o)) await complete({ ...o, steps }, {})
    },
    [patchObjective, complete]
  )

  const addError = useCallback(async () => {
    const note = errNote.trim()
    if (!note || !userId) return
    setErrNote('')
    setErrFailure(null)
    const { data, error } = await supabase
      .from('study_errors')
      .insert({ user_id: userId, course: errCourse, topic_id: errTopic || null, note })
      .select('*')
      .single()
    if (error || !data) {
      setErrNote(prev => prev || note)
      setErrFailure(`That entry didn't save${error ? `: ${error.message}` : ''}. It's back in the box, try again.`)
      load()
    } else {
      setErrors(prev => [data as StudyError, ...prev.filter(x => x.id !== data.id)])
    }
  }, [supabase, userId, errCourse, errTopic, errNote, load])

  const saveErrorEdit = useCallback(async () => {
    if (!errDraft) return
    const note = errDraft.note.trim()
    if (!note) return
    const patch = { course: errDraft.course, topic_id: errDraft.topic_id || null, note }
    setErrors(prev => prev.map(x => (x.id === errDraft.id ? { ...x, ...patch } : x)))
    setErrDraft(null)
    setErrFailure(null)
    const { error } = await supabase.from('study_errors').update(patch).eq('id', errDraft.id)
    if (error) {
      setErrFailure(`That edit didn't save: ${error.message}`)
      load()
    }
  }, [supabase, errDraft, load])

  const resolveError = useCallback(
    async (e: StudyError) => {
      const resolved_at = e.resolved_at ? null : new Date().toISOString()
      setErrors(prev => prev.map(x => (x.id === e.id ? { ...x, resolved_at } : x)))
      const { error } = await supabase.from('study_errors').update({ resolved_at }).eq('id', e.id)
      if (error) {
        setErrFailure(`That change didn't save: ${error.message}`)
        load()
      }
    },
    [supabase, load]
  )

  const deleteError = useCallback(
    async (id: string) => {
      setErrors(prev => prev.filter(x => x.id !== id))
      const { error } = await supabase.from('study_errors').delete().eq('id', id)
      if (error) {
        setErrFailure(`That entry wasn't deleted: ${error.message}`)
        load()
      }
    },
    [supabase, load]
  )

  if (loading) {
    return (
      <IvenModule title="Study">
        <div className="flex items-center gap-2 font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
          <Loader2 size={16} className="animate-spin" /> Loading your plan…
        </div>
      </IvenModule>
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'topics', label: 'Topics' },
    { id: 'errors', label: `Error log${openErrors.length ? ` (${openErrors.length})` : ''}` },
  ]

  return (
    <IvenModule title="Study">
      <div className="mx-auto w-full max-w-3xl">
        {loadError && (
          <div className="mb-4 px-4 py-3 font-inter text-sm" style={{ ...card, color: READINESS_COLOR.red }}>
            Couldn&apos;t load the plan: {loadError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {COURSES.filter(c => c.examAt).map(c => {
            const days = daysUntil(c.examAt!, today)
            const courseTopics = topics.filter(t => t.course === c.id)
            const ready = courseTopics.filter(t => readinessOf(t.id, checks) === 'green').length
            const pct = courseTopics.length ? (ready / courseTopics.length) * 100 : 0
            return (
              <div key={c.id} className="p-4" style={card}>
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                  <span className="font-mono text-[11px] font-semibold uppercase" style={label}>{c.code}</span>
                </div>
                <div className="mt-2 font-mono text-3xl font-bold tabular-nums" style={{ color: 'var(--iven-text)' }}>
                  {days > 0 ? days : days === 0 ? 'Today' : 'Done'}
                  {days > 0 && (
                    <span className="font-inter text-sm font-medium ml-1.5" style={{ color: 'var(--iven-muted)' }}>
                      {days === 1 ? 'day' : 'days'}
                    </span>
                  )}
                </div>
                <div className="mt-1 font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>{c.examLabel}</div>
                <div className="mt-3 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--iven-grid)' }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: READINESS_COLOR.green }} />
                </div>
                <div className="mt-1.5 font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>
                  {ready} of {courseTopics.length} topics ready
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex gap-1 mb-5" role="tablist" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
          {tabs.map(t => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="px-4 py-2.5 font-inter text-sm font-semibold -mb-px"
              style={{
                color: tab === t.id ? 'var(--iven-text)' : 'var(--iven-muted)',
                borderBottom: `2px solid ${tab === t.id ? 'var(--iven-accent)' : 'transparent'}`,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <div className="font-inter text-lg font-semibold" style={{ color: 'var(--iven-text)' }}>
                {shortDate(today)}
              </div>
              <div className="font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
                {shownToday.length === 0
                  ? 'Nothing scheduled'
                  : minutesLeft === 0
                    ? `All ${shownToday.length} done`
                    : `${doneToday} of ${shownToday.length} done · ${minutesLabel(minutesLeft)} left`}
              </div>
            </div>

            {filterCourses.length > 1 && (
              <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Filter by class">
                {[null, ...filterCourses].map(c => {
                  const id = c ? c.id : 'all'
                  const active = courseFilter === id
                  const open = todayList.filter(o => !o.done_at && (!c || o.course === c.id)).length
                  return (
                    <button
                      key={id}
                      onClick={() => setCourseFilter(active ? 'all' : id)}
                      aria-pressed={active}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-inter text-xs font-semibold"
                      style={
                        active
                          ? { background: 'var(--iven-text)', color: 'var(--iven-bg)', border: '1px solid var(--iven-text)' }
                          : { background: 'var(--iven-surface)', color: 'var(--iven-text)', border: '1px solid var(--iven-grid)' }
                      }
                    >
                      {c && <span className="inline-block w-2 h-2 rounded-full" style={{ background: c.color }} />}
                      {c ? c.code : 'All'}
                      <span className="tabular-nums" style={{ opacity: 0.65 }}>{open}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {shownToday.length === 0 && (
              <div className="p-5 font-inter text-sm" style={{ ...card, color: 'var(--iven-muted)' }}>
                {courseFilter === 'all'
                  ? 'No objectives for today. Pull one forward from Next up to get ahead.'
                  : `Nothing for ${COURSE_BY_ID[courseFilter].code} today.`}
              </div>
            )}

            {COURSES.map(course => {
              const items = shownToday.filter(o => o.course === course.id)
              if (!items.length) return null
              return (
                <section key={course.id} className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: course.color }} />
                      <span className="font-mono text-[11px] font-semibold uppercase" style={label}>
                        {course.code} · {course.name}
                      </span>
                    </div>
                    {course.filesUrl && (
                      <a
                        href={course.filesUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-inter text-xs font-medium underline"
                        style={{ color: 'var(--iven-muted)' }}
                      >
                        Files <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  <div className="flex flex-col gap-3">
                    {items.map(o => {
                      const done = !!o.done_at
                      const carried = !done && o.plan_date < today
                      const ahead = o.original_date > today
                      const asking = !done && o.steps.length > 0 && o.steps.every(s => s.done)
                      return (
                        <article
                          key={o.id}
                          className="p-4"
                          style={{ ...card, borderLeft: `4px solid ${course.color}`, opacity: done ? 0.7 : 1 }}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3
                              className="font-inter text-base font-semibold m-0"
                              style={{ color: 'var(--iven-text)', textDecoration: done ? 'line-through' : 'none' }}
                            >
                              {o.title}
                            </h3>
                            <div className="flex items-center gap-2 font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>
                              {carried && (
                                <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: READINESS_COLOR.red, color: '#fff' }}>
                                  Carried from {shortDate(o.plan_date)}
                                </span>
                              )}
                              {ahead && (
                                <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: READINESS_COLOR.green, color: '#fff' }}>
                                  Ahead of schedule
                                </span>
                              )}
                              {ahead && !done && (
                                <button
                                  onClick={() => patchObjective(o.id, { plan_date: o.original_date })}
                                  className="font-semibold underline"
                                  style={{ color: 'var(--iven-muted)' }}
                                >
                                  Put back
                                </button>
                              )}
                              <span className="tabular-nums">{minutesLabel(o.minutes)}</span>
                            </div>
                          </div>
                          {o.detail && (
                            <p className="font-inter text-sm mt-1.5 mb-0" style={{ color: 'var(--iven-muted)' }}>
                              {o.detail}
                            </p>
                          )}
                          <ul className="list-none p-0 mt-3 mb-0 flex flex-col gap-1.5">
                            {o.steps.map((s, i) => (
                              <li key={i}>
                                <button
                                  onClick={() => toggleStep(o, i)}
                                  aria-pressed={s.done}
                                  className="w-full flex items-start gap-3 text-left px-2 py-1.5 rounded-lg"
                                >
                                  <span
                                    className="mt-0.5 flex-none w-5 h-5 rounded-md flex items-center justify-center"
                                    style={{
                                      border: `1.5px solid ${s.done ? course.color : 'var(--iven-muted)'}`,
                                      background: s.done ? course.color : 'transparent',
                                    }}
                                  >
                                    {s.done && <Check size={14} color="#fff" strokeWidth={3} />}
                                  </span>
                                  <span
                                    className="font-inter text-sm"
                                    style={{ color: s.done ? 'var(--iven-muted)' : 'var(--iven-text)' }}
                                  >
                                    {s.label}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>

                          {asking && o.kind === 'topic' && !!o.topic_id && (
                            <div className="mt-3 p-3 rounded-lg" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}>
                              <div className="font-inter text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>
                                Did you solve the last set clean, from a blank page?
                              </div>
                              <div className="flex gap-2 mt-2.5">
                                <button
                                  onClick={() => complete(o, { clean: true })}
                                  className="px-4 py-2 rounded-lg font-inter text-sm font-semibold"
                                  style={{ background: READINESS_COLOR.green, color: '#fff' }}
                                >
                                  Yes, clean
                                </button>
                                <button
                                  onClick={() => complete(o, { clean: false })}
                                  className="px-4 py-2 rounded-lg font-inter text-sm font-semibold"
                                  style={{ border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                                >
                                  Not yet
                                </button>
                              </div>
                            </div>
                          )}

                          {asking && o.kind === 'exam' && (
                            <form
                              className="mt-3 p-3 rounded-lg flex flex-wrap items-center gap-2"
                              style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
                              onSubmit={ev => {
                                ev.preventDefault()
                                const draft = scoreDrafts[o.id] ?? ''
                                const n = Number(draft)
                                const score = draft.trim() !== '' && Number.isFinite(n)
                                  ? Math.min(100, Math.max(0, Math.round(n)))
                                  : null
                                complete(o, { score })
                              }}
                            >
                              <label htmlFor={`score-${o.id}`} className="font-inter text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>
                                Score (%)
                              </label>
                              <input
                                id={`score-${o.id}`}
                                inputMode="numeric"
                                value={scoreDrafts[o.id] ?? ''}
                                onChange={ev => setScoreDrafts(prev => ({ ...prev, [o.id]: ev.target.value }))}
                                className="w-20 px-2 py-1.5 rounded-lg font-mono text-sm"
                                style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                              />
                              <button
                                type="submit"
                                className="px-4 py-2 rounded-lg font-inter text-sm font-semibold"
                                style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
                              >
                                Save
                              </button>
                            </form>
                          )}

                          {asking && !needsAnswer(o) && (
                            <button
                              onClick={() => complete(o, {})}
                              className="mt-3 px-4 py-2 rounded-lg font-inter text-sm font-semibold"
                              style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
                            >
                              Mark done
                            </button>
                          )}

                          {done && o.score !== null && (
                            <div className="mt-2 font-mono text-sm font-semibold" style={{ color: o.score >= 90 ? READINESS_COLOR.green : 'var(--iven-text)' }}>
                              Score: {o.score}%
                            </div>
                          )}
                        </article>
                      )
                    })}
                  </div>
                </section>
              )
            })}

            {upcoming.length > 0 && (
              <section className="mt-8">
                <div className="font-mono text-[11px] font-semibold uppercase mb-2" style={label}>Next up</div>
                {upcoming.map(group => (
                  <div key={group.date} className="mb-4">
                    <div className="font-inter text-sm font-semibold mb-1.5" style={{ color: 'var(--iven-text)' }}>
                      {group.date === addDaysToDateStr(today, 1) ? 'Tomorrow' : shortDate(group.date)}
                    </div>
                    <div style={card}>
                      {group.items.map((o, i) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                          style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex-none inline-block w-2 h-2 rounded-full" style={{ background: COURSE_BY_ID[o.course].color }} />
                            <span className="font-inter text-sm truncate" style={{ color: 'var(--iven-text)' }}>{o.title}</span>
                          </div>
                          <button
                            onClick={() => patchObjective(o.id, { plan_date: today })}
                            className="flex-none inline-flex items-center gap-0.5 font-inter text-xs font-semibold"
                            style={{ color: 'var(--iven-muted)' }}
                          >
                            Do today <ChevronRight size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        {tab === 'topics' && (
          <div>
            <p className="font-inter text-sm mt-0 mb-5" style={{ color: 'var(--iven-muted)' }}>
              A topic is ready after {READY_DAYS} different days where you solved it clean from a blank page.
              Tap &ldquo;Clean today&rdquo; when a mixed set or practice exam proves it.
            </p>
            {COURSES.map(course => {
              const courseTopics = topics.filter(t => t.course === course.id)
              if (!courseTopics.length) return null
              return (
                <section key={course.id} className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: course.color }} />
                    <span className="font-mono text-[11px] font-semibold uppercase" style={label}>{course.code}</span>
                    {course.rules && (
                      <span className="font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>· {course.rules}</span>
                    )}
                  </div>
                  <div style={card}>
                    {courseTopics.map((t, i) => {
                      const r = readinessOf(t.id, checks)
                      const cleanToday = checks.some(c => c.topic_id === t.id && c.check_date === today && c.clean)
                      const open = openErrors.filter(e => e.topic_id === t.id).length
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                          style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}
                        >
                          <div className="min-w-0">
                            <div className="font-inter text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>{t.title}</div>
                            <div className="flex flex-wrap items-center gap-x-2 mt-0.5 font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="inline-block w-2 h-2 rounded-full" style={{ background: READINESS_COLOR[r] }} />
                                {READINESS_LABEL[r]}
                              </span>
                              {open > 0 && <span>· {open} open {open === 1 ? 'error' : 'errors'}</span>}
                              {t.source && <span>· {t.source}</span>}
                            </div>
                          </div>
                          <button
                            onClick={() => (cleanToday ? removeCheck(t.id) : recordCheck(t.id, true))}
                            aria-pressed={cleanToday}
                            className="flex-none px-3 py-1.5 rounded-lg font-inter text-xs font-semibold"
                            style={
                              cleanToday
                                ? { background: READINESS_COLOR.green, color: '#fff' }
                                : { border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }
                            }
                          >
                            {cleanToday ? 'Clean today ✓' : 'Clean today'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        )}

        {tab === 'errors' && (
          <div>
            <form
              className="p-4 mb-5 flex flex-col gap-2.5"
              style={card}
              onSubmit={ev => {
                ev.preventDefault()
                addError()
              }}
            >
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Course"
                  value={errCourse}
                  onChange={ev => {
                    setErrCourse(ev.target.value as CourseId)
                    setErrTopic('')
                  }}
                  className="px-2 py-2 rounded-lg font-inter text-sm"
                  style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                >
                  {COURSES.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}
                </select>
                <select
                  aria-label="Topic"
                  value={errTopic}
                  onChange={ev => setErrTopic(ev.target.value)}
                  className="flex-1 min-w-[160px] px-2 py-2 rounded-lg font-inter text-sm"
                  style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                >
                  <option value="">No topic</option>
                  {topics.filter(t => t.course === errCourse).map(t => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="What went wrong"
                  value={errNote}
                  onChange={ev => setErrNote(ev.target.value)}
                  placeholder="What went wrong, in one line"
                  className="flex-1 px-3 py-2 rounded-lg font-inter text-sm"
                  style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                />
                <button
                  type="submit"
                  disabled={!errNote.trim()}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg font-inter text-sm font-semibold disabled:opacity-50"
                  style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
                >
                  <Plus size={16} /> Log
                </button>
              </div>
            </form>

            {errFailure && (
              <div role="alert" className="mb-4 px-4 py-3 font-inter text-sm" style={{ ...card, color: READINESS_COLOR.red }}>
                {errFailure}
              </div>
            )}

            {errors.length === 0 ? (
              <div className="p-5 font-inter text-sm" style={{ ...card, color: 'var(--iven-muted)' }}>
                No errors logged yet. Add one line for every problem you miss; the day before each exam you re-solve this list.
              </div>
            ) : (
              <div style={card}>
                {errors.map((e, i) => {
                  const draft = errDraft?.id === e.id ? errDraft : null
                  const field: React.CSSProperties = {
                    background: 'var(--iven-bg)',
                    border: '1px solid var(--iven-muted)',
                    color: 'var(--iven-text)',
                  }
                  if (draft) {
                    return (
                      <form
                        key={e.id}
                        className="flex flex-col gap-2.5 px-4 py-3"
                        style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}
                        onSubmit={ev => {
                          ev.preventDefault()
                          saveErrorEdit()
                        }}
                        onKeyDown={ev => {
                          if (ev.key === 'Escape') setErrDraft(null)
                        }}
                      >
                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label="Course"
                            value={draft.course}
                            onChange={ev => setErrDraft({ ...draft, course: ev.target.value as CourseId, topic_id: '' })}
                            className="px-2 py-2 rounded-lg font-inter text-sm"
                            style={field}
                          >
                            {COURSES.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}
                          </select>
                          <select
                            aria-label="Topic"
                            value={draft.topic_id}
                            onChange={ev => setErrDraft({ ...draft, topic_id: ev.target.value })}
                            className="flex-1 min-w-[160px] px-2 py-2 rounded-lg font-inter text-sm"
                            style={field}
                          >
                            <option value="">No topic</option>
                            {topics.filter(t => t.course === draft.course).map(t => (
                              <option key={t.id} value={t.id}>{t.title}</option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          aria-label="What went wrong"
                          autoFocus
                          rows={2}
                          value={draft.note}
                          onChange={ev => setErrDraft({ ...draft, note: ev.target.value })}
                          onKeyDown={ev => {
                            if (ev.key === 'Enter' && !ev.shiftKey) {
                              ev.preventDefault()
                              saveErrorEdit()
                            }
                          }}
                          className="w-full px-3 py-2 rounded-lg font-inter text-sm"
                          style={field}
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setErrDraft(null)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-inter text-sm"
                            style={{ border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }}
                          >
                            <X size={14} /> Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={!draft.note.trim()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-inter text-sm font-semibold disabled:opacity-50"
                            style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
                          >
                            <Check size={14} /> Save
                          </button>
                        </div>
                      </form>
                    )
                  }
                  return (
                    <div
                      key={e.id}
                      className="flex items-start gap-3 px-4 py-3"
                      style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}
                    >
                      <button
                        onClick={() => resolveError(e)}
                        aria-pressed={!!e.resolved_at}
                        aria-label={e.resolved_at ? 'Mark as open' : 'Mark as fixed'}
                        className="mt-0.5 flex-none w-5 h-5 rounded-md flex items-center justify-center"
                        style={{
                          border: `1.5px solid ${e.resolved_at ? READINESS_COLOR.green : 'var(--iven-muted)'}`,
                          background: e.resolved_at ? READINESS_COLOR.green : 'transparent',
                        }}
                      >
                        {e.resolved_at && <Check size={14} color="#fff" strokeWidth={3} />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div
                          className="font-inter text-sm whitespace-pre-wrap break-words"
                          style={{
                            color: e.resolved_at ? 'var(--iven-muted)' : 'var(--iven-text)',
                            textDecoration: e.resolved_at ? 'line-through' : 'none',
                          }}
                        >
                          {e.note}
                        </div>
                        <div className="font-inter text-xs mt-0.5" style={{ color: 'var(--iven-muted)' }}>
                          {COURSE_BY_ID[e.course]?.code ?? e.course}
                          {e.topic_id && topicById.get(e.topic_id) ? ` · ${topicById.get(e.topic_id)!.title}` : ''}
                          {` · ${shortDate(easternDateStr(new Date(e.created_at)))}`}
                        </div>
                      </div>
                      <button
                        onClick={() => setErrDraft({ id: e.id, course: e.course, topic_id: e.topic_id ?? '', note: e.note })}
                        aria-label="Edit entry"
                        className="flex-none p-1"
                        style={{ color: 'var(--iven-muted)' }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => deleteError(e.id)}
                        aria-label="Delete entry"
                        className="flex-none p-1"
                        style={{ color: 'var(--iven-muted)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </IvenModule>
  )
}
