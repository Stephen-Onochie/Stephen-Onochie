'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { addDaysToDateStr } from '@/lib/dates'
import { easternInputToIso, isoToEasternInput } from '@/lib/todo/dates'
import { byDeadline, isOpen, workDay } from '@/lib/study/assignments'
import type { AssignmentKind, AssignmentStatus, StudyAssignment, StudyCourse } from '@/types/study'
import AssignmentRow from './AssignmentRow'
import { CourseTag, Empty, card, field, primaryButton, quietButton } from './ui'

type View = 'open' | 'week' | 'done' | 'all'
type Lookup = (slug: string) => Pick<StudyCourse, 'slug' | 'code' | 'name' | 'color'>

export interface AssignmentDraft {
  id: string | null
  course: string
  title: string
  kind: AssignmentKind
  grade_group: string
  opens: string
  due: string
  target_date: string
  points_possible: string
  points_earned: string
  status: AssignmentStatus
  notes: string
}

const KINDS: AssignmentKind[] = ['quiz', 'exam', 'homework', 'project', 'reading', 'task', 'other']
const STATUSES: { id: AssignmentStatus; label: string }[] = [
  { id: 'todo', label: 'To do' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
  { id: 'skipped', label: 'Skipped' },
]

export function draftFrom(a: StudyAssignment): AssignmentDraft {
  return {
    id: a.id,
    course: a.course,
    title: a.title,
    kind: a.kind,
    grade_group: a.grade_group ?? '',
    opens: isoToEasternInput(a.opens_at),
    due: isoToEasternInput(a.due_at),
    target_date: a.target_date ?? '',
    points_possible: a.points_possible === null ? '' : String(a.points_possible),
    points_earned: a.points_earned === null ? '' : String(a.points_earned),
    status: a.status,
    notes: a.notes ?? '',
  }
}

const numOrNull = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s))

export function draftToRow(d: AssignmentDraft) {
  return {
    course: d.course,
    title: d.title.trim(),
    kind: d.kind,
    grade_group: d.grade_group || null,
    opens_at: easternInputToIso(d.opens),
    due_at: easternInputToIso(d.due),
    target_date: d.target_date || null,
    points_possible: numOrNull(d.points_possible),
    points_earned: numOrNull(d.points_earned),
    status: d.status,
    notes: d.notes.trim() || null,
  }
}

export default function AssignmentsTab({
  today,
  courses,
  courseOf,
  assignments,
  onCompleteAssignment,
  onReopenAssignment,
  onSave,
  onDelete,
}: {
  today: string
  courses: StudyCourse[]
  courseOf: Lookup
  assignments: StudyAssignment[]
  onCompleteAssignment: (a: StudyAssignment, earned: number | null) => void
  onReopenAssignment: (a: StudyAssignment) => void
  onSave: (d: AssignmentDraft) => Promise<boolean>
  onDelete: (id: string) => void
}) {
  const [view, setView] = useState<View>('open')
  const [course, setCourse] = useState<string>('all')
  const [draft, setDraft] = useState<AssignmentDraft | null>(null)
  const [saving, setSaving] = useState(false)

  const weekEnd = addDaysToDateStr(today, 7)
  const shown = useMemo(() => {
    return assignments
      .filter(a => course === 'all' || a.course === course)
      .filter(a => {
        if (view === 'open') return isOpen(a)
        if (view === 'done') return a.status === 'done' || a.status === 'skipped'
        if (view === 'week') {
          const day = workDay(a)
          return isOpen(a) && day !== null && day <= weekEnd
        }
        return true
      })
      .sort(byDeadline)
  }, [assignments, course, view, weekEnd])

  const blank = (): AssignmentDraft => ({
    id: null,
    course: course !== 'all' ? course : courses[0]?.slug ?? '',
    title: '',
    kind: 'homework',
    grade_group: '',
    opens: '',
    due: '',
    target_date: '',
    points_possible: '',
    points_earned: '',
    status: 'todo',
    notes: '',
  })

  const groupsFor = (slug: string) => courses.find(c => c.slug === slug)?.grading?.groups ?? []

  const submit = async () => {
    if (!draft || !draft.title.trim() || !draft.course) return
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) setDraft(null)
  }

  const views: { id: View; label: string }[] = [
    { id: 'open', label: 'Open' },
    { id: 'week', label: 'This week' },
    { id: 'done', label: 'Done' },
    { id: 'all', label: 'All' },
  ]

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {views.map(v => (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              aria-pressed={view === v.id}
              className="px-3 py-1.5 rounded-full text-xs font-semibold"
              style={
                view === v.id
                  ? { background: 'var(--iven-text)', color: 'var(--iven-bg)', border: '1px solid var(--iven-text)' }
                  : { background: 'var(--iven-surface)', color: 'var(--iven-text)', border: '1px solid var(--iven-grid)' }
              }
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {courses.length > 1 && (
            <select aria-label="Course" value={course} onChange={ev => setCourse(ev.target.value)} className="px-2 py-1.5 rounded-lg text-sm" style={field}>
              <option value="all">All courses</option>
              {courses.map(c => <option key={c.slug} value={c.slug}>{c.code}</option>)}
            </select>
          )}
          <button
            onClick={() => setDraft(blank())}
            disabled={!courses.length}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold disabled:opacity-50"
            style={primaryButton}
          >
            <Plus size={15} /> Add
          </button>
        </div>
      </div>

      {draft && (
        <form
          className="p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 gap-3"
          style={card}
          onSubmit={ev => {
            ev.preventDefault()
            submit()
          }}
          onKeyDown={ev => {
            if (ev.key === 'Escape') setDraft(null)
          }}
        >
          <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Title
            <input autoFocus value={draft.title} onChange={ev => setDraft({ ...draft, title: ev.target.value })} className="px-3 py-2 rounded-lg text-sm font-normal" style={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Course
            <select value={draft.course} onChange={ev => setDraft({ ...draft, course: ev.target.value, grade_group: '' })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field}>
              {courses.map(c => <option key={c.slug} value={c.slug}>{c.code}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
              Kind
              <select value={draft.kind} onChange={ev => setDraft({ ...draft, kind: ev.target.value as AssignmentKind })} className="px-2 py-2 rounded-lg text-sm font-normal capitalize" style={field}>
                {KINDS.map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
              Status
              <select value={draft.status} onChange={ev => setDraft({ ...draft, status: ev.target.value as AssignmentStatus })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field}>
                {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Opens
            <input type="datetime-local" value={draft.opens} onChange={ev => setDraft({ ...draft, opens: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Hard deadline
            <input type="datetime-local" value={draft.due} onChange={ev => setDraft({ ...draft, due: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Plan to do it on
            <input type="date" value={draft.target_date} onChange={ev => setDraft({ ...draft, target_date: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Grade group
            <select value={draft.grade_group} onChange={ev => setDraft({ ...draft, grade_group: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal" style={field}>
              <option value="">Not graded</option>
              {groupsFor(draft.course).map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
              Points possible
              <input inputMode="decimal" value={draft.points_possible} onChange={ev => setDraft({ ...draft, points_possible: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal tabular-nums" style={field} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
              Points earned
              <input inputMode="decimal" value={draft.points_earned} onChange={ev => setDraft({ ...draft, points_earned: ev.target.value })} className="px-2 py-2 rounded-lg text-sm font-normal tabular-nums" style={field} />
            </label>
          </div>
          <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-semibold" style={{ color: 'var(--iven-soft)' }}>
            Notes
            <textarea rows={2} value={draft.notes} onChange={ev => setDraft({ ...draft, notes: ev.target.value })} className="px-3 py-2 rounded-lg text-sm font-normal" style={field} />
          </label>
          <div className="sm:col-span-2 flex flex-wrap justify-between gap-2">
            {draft.id ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(draft.id!)
                  setDraft(null)
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm"
                style={{ color: 'var(--iven-soft)' }}
              >
                <Trash2 size={14} /> Delete
              </button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" onClick={() => setDraft(null)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm" style={quietButton}>
                <X size={14} /> Cancel
              </button>
              <button type="submit" disabled={saving || !draft.title.trim()} className="px-4 py-1.5 rounded-lg text-sm font-semibold disabled:opacity-50" style={primaryButton}>
                {draft.id ? 'Save' : 'Add'}
              </button>
            </div>
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <Empty>{assignments.length ? 'Nothing here.' : 'No assignments yet. Add one, or ask Claude to load a syllabus.'}</Empty>
      ) : (
        Array.from(new Set(shown.map(a => a.course))).map(slug => {
          const c = courseOf(slug)
          return (
            <section key={slug} className="mb-6">
              <div className="mb-2"><CourseTag code={c.code} name={c.name} color={c.color} /></div>
              <div style={card}>
                {shown.filter(a => a.course === slug).map((a, i) => (
                  <AssignmentRow
                    key={a.id}
                    a={a}
                    color={c.color}
                    today={today}
                    bordered={i > 0}
                    onComplete={onCompleteAssignment}
                    onReopen={onReopenAssignment}
                    onEdit={x => setDraft(draftFrom(x))}
                  />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
