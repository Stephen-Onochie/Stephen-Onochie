'use client'

import { READINESS_COLOR, READINESS_LABEL, READY_DAYS, readinessOf } from '@/lib/study/courses'
import type { StudyCheck, StudyCourse, StudyError, StudyTopic } from '@/types/study'
import { CourseTag, Empty, card, quietButton } from './ui'

type Lookup = (slug: string) => Pick<StudyCourse, 'slug' | 'code' | 'name' | 'color'>

export default function TopicsTab({
  today,
  courseOf,
  topics,
  checks,
  openErrors,
  onClean,
  onUnclean,
}: {
  today: string
  courseOf: Lookup
  topics: StudyTopic[]
  checks: StudyCheck[]
  openErrors: StudyError[]
  onClean: (topicId: string) => void
  onUnclean: (topicId: string) => void
}) {
  if (!topics.length) return <Empty>No topics yet.</Empty>
  return (
    <div>
      <p className="text-sm mt-0 mb-5" style={{ color: 'var(--iven-soft)' }}>
        A topic is ready after {READY_DAYS} different days where you recalled it clean from a blank page.
      </p>
      {Array.from(new Set(topics.map(t => t.course))).map(slug => {
        const c = courseOf(slug)
        const courseTopics = topics.filter(t => t.course === slug)
        return (
          <section key={slug} className="mb-6">
            <div className="mb-2"><CourseTag code={c.code} name={c.name} color={c.color} /></div>
            <div style={card}>
              {courseTopics.map((t, i) => {
                const r = readinessOf(t.id, checks)
                const cleanToday = checks.some(k => k.topic_id === t.id && k.check_date === today && k.clean)
                const open = openErrors.filter(e => e.topic_id === t.id).length
                return (
                  <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderTop: i ? '1px solid var(--iven-grid)' : 'none' }}>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>{t.title}</div>
                      <div className="flex flex-wrap items-center gap-x-2 mt-0.5 text-xs" style={{ color: 'var(--iven-soft)' }}>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block w-2 h-2 rounded-full" style={{ background: READINESS_COLOR[r] }} />
                          {READINESS_LABEL[r]}
                        </span>
                        {open > 0 && <span>· {open} open {open === 1 ? 'miss' : 'misses'}</span>}
                        {t.source && <span>· {t.source}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => (cleanToday ? onUnclean(t.id) : onClean(t.id))}
                      aria-pressed={cleanToday}
                      className="flex-none px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={cleanToday ? { background: READINESS_COLOR.green, color: '#fff' } : quietButton}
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
  )
}
