'use client'

import { ExternalLink } from 'lucide-react'
import { courseStanding, formatPoints } from '@/lib/study/grades'
import { hasClosed, isOpen } from '@/lib/study/assignments'
import { READINESS_COLOR, readinessOf } from '@/lib/study/courses'
import type { StudyAssignment, StudyCheck, StudyCourse, StudyTopic } from '@/types/study'
import { CourseTag, Empty, card, label } from './ui'

const AI_LABEL: Record<StudyCourse['ai_policy'], string> = {
  none: 'No AI of any kind. Study from the book, lectures and your own notes.',
  planning: 'AI for planning and scheduling only.',
  open: 'AI allowed.',
}

export default function CoursesTab({
  courses,
  assignments,
  topics,
  checks,
}: {
  courses: StudyCourse[]
  assignments: StudyAssignment[]
  topics: StudyTopic[]
  checks: StudyCheck[]
}) {
  if (!courses.length) return <Empty>No courses yet. Ask Claude to add one from a syllabus.</Empty>

  return (
    <div className="flex flex-col gap-4">
      {courses.map(c => {
        const mine = assignments.filter(a => a.course === c.slug)
        const standing = c.grading ? courseStanding(c.grading, mine) : null
        const open = mine.filter(a => isOpen(a) && !hasClosed(a)).length
        const courseTopics = topics.filter(t => t.course === c.slug)
        const ready = courseTopics.filter(t => readinessOf(t.id, checks) === 'green').length
        const overBudget = standing?.budget !== null && standing !== null && standing.lost > (standing.budget ?? Infinity)
        return (
          <article key={c.slug} className="p-4" style={{ ...card, borderLeft: `4px solid ${c.color}` }}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CourseTag code={c.code} color={c.color} />
                <h3 className="text-base font-semibold mt-1 mb-0" style={{ color: 'var(--iven-text)' }}>{c.name}</h3>
                <div className="text-xs mt-0.5" style={{ color: 'var(--iven-soft)' }}>
                  {[c.term, c.instructor].filter(Boolean).join(' · ')}
                </div>
              </div>
              {standing && (
                <div className="text-right">
                  <div className="text-3xl font-bold tabular-nums" style={{ color: 'var(--iven-text)' }}>
                    {standing.percent === null ? '—' : `${standing.percent.toFixed(1)}%`}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--iven-soft)' }}>so far</div>
                </div>
              )}
            </div>

            {standing && standing.budget !== null && (
              <div className="mt-4">
                <div className="flex justify-between text-xs tabular-nums mb-1.5" style={{ color: 'var(--iven-soft)' }}>
                  <span>
                    {formatPoints(standing.lost)} of {formatPoints(standing.budget)} points lost for an {standing.target}
                  </span>
                  <span>Best possible: {standing.bestLetter}</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--iven-grid)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (standing.lost / Math.max(standing.budget, 0.01)) * 100)}%`,
                      background: overBudget ? READINESS_COLOR.red : READINESS_COLOR.yellow,
                    }}
                  />
                </div>
              </div>
            )}

            {standing && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {standing.groups.map(g => (
                  <div key={g.key}>
                    <div className="tabular-nums text-[11px] font-semibold uppercase" style={label}>{g.label} · {g.points} pts</div>
                    <div className="text-sm tabular-nums mt-0.5" style={{ color: 'var(--iven-text)' }}>
                      {g.graded ? `${formatPoints(g.earned)} / ${formatPoints(g.possible)}` : 'Nothing graded'}
                      {g.dropped > 0 && <span style={{ color: 'var(--iven-soft)' }}> · lowest dropped</span>}
                    </div>
                  </div>
                ))}
                <div>
                  <div className="tabular-nums text-[11px] font-semibold uppercase" style={label}>Open items</div>
                  <div className="text-sm tabular-nums mt-0.5" style={{ color: 'var(--iven-text)' }}>{open}</div>
                </div>
                {courseTopics.length > 0 && (
                  <div>
                    <div className="tabular-nums text-[11px] font-semibold uppercase" style={label}>Topics ready</div>
                    <div className="text-sm tabular-nums mt-0.5" style={{ color: 'var(--iven-text)' }}>{ready} of {courseTopics.length}</div>
                  </div>
                )}
              </div>
            )}

            {c.rules && <p className="text-sm mt-4 mb-0" style={{ color: 'var(--iven-soft)' }}>{c.rules}</p>}
            <p className="text-sm mt-2 mb-0 font-semibold" style={{ color: c.ai_policy === 'none' ? READINESS_COLOR.red : 'var(--iven-soft)' }}>
              {AI_LABEL[c.ai_policy]}
            </p>
            {c.links.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-3">
                {c.links.map(l => (
                  <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium underline" style={{ color: 'var(--iven-soft)' }}>
                    {l.label} <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
