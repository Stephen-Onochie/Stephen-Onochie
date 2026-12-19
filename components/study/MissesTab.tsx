'use client'

import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { easternDateStr } from '@/lib/dates'
import { READINESS_COLOR } from '@/lib/study/courses'
import type { StudyCourse, StudyError, StudyTopic } from '@/types/study'
import { Empty, card, field, primaryButton, quietButton, shortDate } from './ui'

type Lookup = (slug: string) => Pick<StudyCourse, 'slug' | 'code' | 'name' | 'color'>
type Draft = { id: string; course: string; topic_id: string; note: string }

export default function MissesTab({
  courses,
  courseOf,
  topics,
  errors,
  failure,
  onAdd,
  onSave,
  onResolve,
  onDelete,
}: {
  courses: StudyCourse[]
  courseOf: Lookup
  topics: StudyTopic[]
  errors: StudyError[]
  failure: string | null
  onAdd: (entry: { course: string; topic_id: string | null; note: string }) => Promise<boolean>
  onSave: (id: string, patch: { course: string; topic_id: string | null; note: string }) => void
  onResolve: (e: StudyError) => void
  onDelete: (id: string) => void
}) {
  const [course, setCourse] = useState(courses[0]?.slug ?? '')
  const [topic, setTopic] = useState('')
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const topicTitle = new Map(topics.map(t => [t.id, t.title]))

  const add = async () => {
    const text = note.trim()
    if (!text || !course) return
    setNote('')
    const ok = await onAdd({ course, topic_id: topic || null, note: text })
    if (!ok) setNote(prev => prev || text)
  }

  const saveDraft = () => {
    if (!draft || !draft.note.trim()) return
    onSave(draft.id, { course: draft.course, topic_id: draft.topic_id || null, note: draft.note.trim() })
    setDraft(null)
  }

  return (
    <div>
      <form
        className="p-4 mb-5 flex flex-col gap-2.5"
        style={card}
        onSubmit={ev => {
          ev.preventDefault()
          add()
        }}
      >
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Course"
            value={course}
            onChange={ev => {
              setCourse(ev.target.value)
              setTopic('')
            }}
            className="px-2 py-2 rounded-lg text-sm"
            style={field}
          >
            {courses.map(c => <option key={c.slug} value={c.slug}>{c.code}</option>)}
          </select>
          <select aria-label="Topic" value={topic} onChange={ev => setTopic(ev.target.value)} className="flex-1 min-w-[160px] px-2 py-2 rounded-lg text-sm" style={field}>
            <option value="">No topic</option>
            {topics.filter(t => t.course === course).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <input
            aria-label="What you missed"
            value={note}
            onChange={ev => setNote(ev.target.value)}
            placeholder="What you missed, in one line"
            className="flex-1 px-3 py-2 rounded-lg text-sm"
            style={field}
          />
          <button type="submit" disabled={!note.trim() || !course} className="inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50" style={primaryButton}>
            <Plus size={16} /> Log
          </button>
        </div>
      </form>

      {failure && (
        <div role="alert" className="mb-4 px-4 py-3 text-sm" style={{ ...card, color: READINESS_COLOR.red }}>{failure}</div>
      )}

      {errors.length === 0 ? (
        <Empty>No misses logged. Add one line for every quiz or exam question you miss, and re-solve the list before each exam.</Empty>
      ) : (
        <div style={card}>
          {errors.map((e, i) => {
            if (draft?.id === e.id) {
              return (
                <form
                  key={e.id}
                  className="flex flex-col gap-2.5 px-4 py-3"
                  style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}
                  onSubmit={ev => {
                    ev.preventDefault()
                    saveDraft()
                  }}
                  onKeyDown={ev => {
                    if (ev.key === 'Escape') setDraft(null)
                  }}
                >
                  <div className="flex flex-wrap gap-2">
                    <select aria-label="Course" value={draft.course} onChange={ev => setDraft({ ...draft, course: ev.target.value, topic_id: '' })} className="px-2 py-2 rounded-lg text-sm" style={field}>
                      {courses.map(c => <option key={c.slug} value={c.slug}>{c.code}</option>)}
                    </select>
                    <select aria-label="Topic" value={draft.topic_id} onChange={ev => setDraft({ ...draft, topic_id: ev.target.value })} className="flex-1 min-w-[160px] px-2 py-2 rounded-lg text-sm" style={field}>
                      <option value="">No topic</option>
                      {topics.filter(t => t.course === draft.course).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </div>
                  <textarea
                    aria-label="What you missed"
                    autoFocus
                    rows={2}
                    value={draft.note}
                    onChange={ev => setDraft({ ...draft, note: ev.target.value })}
                    onKeyDown={ev => {
                      if (ev.key === 'Enter' && !ev.shiftKey) {
                        ev.preventDefault()
                        saveDraft()
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg text-sm"
                    style={field}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setDraft(null)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm" style={quietButton}>
                      <X size={14} /> Cancel
                    </button>
                    <button type="submit" disabled={!draft.note.trim()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold disabled:opacity-50" style={primaryButton}>
                      <Check size={14} /> Save
                    </button>
                  </div>
                </form>
              )
            }
            return (
              <div key={e.id} className="flex items-start gap-3 px-4 py-3" style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}>
                <button
                  onClick={() => onResolve(e)}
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
                    className="text-sm whitespace-pre-wrap break-words"
                    style={{ color: e.resolved_at ? 'var(--iven-muted)' : 'var(--iven-text)', textDecoration: e.resolved_at ? 'line-through' : 'none' }}
                  >
                    {e.note}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--iven-soft)' }}>
                    {courseOf(e.course).code}
                    {e.topic_id && topicTitle.get(e.topic_id) ? ` · ${topicTitle.get(e.topic_id)}` : ''}
                    {` · ${shortDate(easternDateStr(new Date(e.created_at)))}`}
                  </div>
                </div>
                <button onClick={() => setDraft({ id: e.id, course: e.course, topic_id: e.topic_id ?? '', note: e.note })} aria-label="Edit entry" className="flex-none p-1" style={{ color: 'var(--iven-muted)' }}>
                  <Pencil size={15} />
                </button>
                <button onClick={() => onDelete(e.id)} aria-label="Delete entry" className="flex-none p-1" style={{ color: 'var(--iven-muted)' }}>
                  <Trash2 size={15} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
