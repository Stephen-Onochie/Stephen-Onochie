'use client'

import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { addDaysToDateStr } from '@/lib/dates'
import type { StudyAssignment, StudyCourse, StudyObjective } from '@/types/study'
import AssignmentRow from './AssignmentRow'
import ObjectiveCard from './ObjectiveCard'
import { CourseTag, Empty, card, label, minutesLabel, shortDate } from './ui'

type Lookup = (slug: string) => Pick<StudyCourse, 'slug' | 'code' | 'name' | 'color'>

export default function TodayTab({
  today,
  courseOf,
  objectives,
  dueSoon,
  onCompleteAssignment,
  onReopenAssignment,
  onToggleStep,
  onCompleteObjective,
  onPatchObjective,
}: {
  today: string
  courseOf: Lookup
  objectives: StudyObjective[]
  dueSoon: StudyAssignment[]
  onCompleteAssignment: (a: StudyAssignment, earned: number | null) => void
  onReopenAssignment: (a: StudyAssignment) => void
  onToggleStep: (o: StudyObjective, index: number) => void
  onCompleteObjective: (o: StudyObjective, opts: { clean?: boolean; score?: number | null }) => void
  onPatchObjective: (id: string, patch: Partial<StudyObjective>) => void
}) {
  const [filter, setFilter] = useState<string>('all')

  const todayList = useMemo(
    () => objectives.filter(o => (o.done_at ? o.done_date === today : o.plan_date <= today)),
    [objectives, today]
  )
  const slugs = useMemo(
    () => Array.from(new Set([...dueSoon.map(a => a.course), ...todayList.map(o => o.course)])),
    [dueSoon, todayList]
  )
  const match = (course: string) => filter === 'all' || course === filter
  const shown = todayList.filter(o => match(o.course))
  const shownDue = dueSoon.filter(a => match(a.course))
  const upcoming = useMemo(() => {
    const future = objectives.filter(
      o => !o.done_at && o.plan_date > today && (filter === 'all' || o.course === filter)
    )
    const dates = Array.from(new Set(future.map(o => o.plan_date))).slice(0, 2)
    return dates.map(d => ({ date: d, items: future.filter(o => o.plan_date === d) }))
  }, [objectives, today, filter])

  const doneCount = shown.filter(o => o.done_at).length
  const minutesLeft = shown.filter(o => !o.done_at).reduce((s, o) => s + o.minutes, 0)

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div className="text-lg font-semibold" style={{ color: 'var(--iven-text)' }}>{shortDate(today)}</div>
        <div className="text-sm" style={{ color: 'var(--iven-soft)' }}>
          {shown.length === 0
            ? 'No study plan today'
            : minutesLeft === 0
              ? `All ${shown.length} done`
              : `${doneCount} of ${shown.length} done · ${minutesLabel(minutesLeft)} left`}
        </div>
      </div>

      {slugs.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Filter by class">
          {['all', ...slugs].map(slug => {
            const active = filter === slug
            const c = slug === 'all' ? null : courseOf(slug)
            return (
              <button
                key={slug}
                onClick={() => setFilter(active ? 'all' : slug)}
                aria-pressed={active}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold"
                style={
                  active
                    ? { background: 'var(--iven-text)', color: 'var(--iven-bg)', border: '1px solid var(--iven-text)' }
                    : { background: 'var(--iven-surface)', color: 'var(--iven-text)', border: '1px solid var(--iven-grid)' }
                }
              >
                {c && <span className="inline-block w-2 h-2 rounded-full" style={{ background: c.color }} />}
                {c ? c.code : 'All'}
              </button>
            )
          })}
        </div>
      )}

      <section className="mb-6">
        <div className="tabular-nums text-[11px] font-semibold uppercase mb-2" style={label}>Due soon</div>
        {shownDue.length === 0 ? (
          <Empty>Nothing due or planned for today.</Empty>
        ) : (
          <div style={card}>
            {shownDue.map((a, i) => {
              const c = courseOf(a.course)
              return (
                <AssignmentRow
                  key={a.id}
                  a={a}
                  color={c.color}
                  courseCode={c.code}
                  today={today}
                  bordered={i > 0}
                  onComplete={onCompleteAssignment}
                  onReopen={onReopenAssignment}
                />
              )
            })}
          </div>
        )}
      </section>

      <div className="tabular-nums text-[11px] font-semibold uppercase mb-2" style={label}>Study plan</div>
      {shown.length === 0 && <Empty>No objectives for today. Pull one forward from Next up to get ahead.</Empty>}
      {Array.from(new Set(shown.map(o => o.course))).map(slug => {
        const c = courseOf(slug)
        return (
          <section key={slug} className="mb-6">
            <div className="mb-2"><CourseTag code={c.code} name={c.name} color={c.color} /></div>
            <div className="flex flex-col gap-3">
              {shown.filter(o => o.course === slug).map(o => (
                <ObjectiveCard
                  key={o.id}
                  o={o}
                  color={c.color}
                  today={today}
                  onToggleStep={onToggleStep}
                  onComplete={onCompleteObjective}
                  onPatch={onPatchObjective}
                />
              ))}
            </div>
          </section>
        )
      })}

      {upcoming.length > 0 && (
        <section className="mt-8">
          <div className="tabular-nums text-[11px] font-semibold uppercase mb-2" style={label}>Next up</div>
          {upcoming.map(group => (
            <div key={group.date} className="mb-4">
              <div className="text-sm font-semibold mb-1.5" style={{ color: 'var(--iven-text)' }}>
                {group.date === addDaysToDateStr(today, 1) ? 'Tomorrow' : shortDate(group.date)}
              </div>
              <div style={card}>
                {group.items.map((o, i) => (
                  <div key={o.id} className="flex items-center justify-between gap-3 px-4 py-2.5" style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex-none inline-block w-2 h-2 rounded-full" style={{ background: courseOf(o.course).color }} />
                      <span className="text-sm truncate" style={{ color: 'var(--iven-text)' }}>{o.title}</span>
                    </div>
                    <button
                      onClick={() => onPatchObjective(o.id, { plan_date: today })}
                      className="flex-none inline-flex items-center gap-0.5 text-xs font-semibold"
                      style={{ color: 'var(--iven-soft)' }}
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
  )
}
