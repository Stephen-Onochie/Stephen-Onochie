'use client'

import { forwardRef, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { formatDue } from '@/lib/todo/dates'
import { parseTodoInput } from '@/lib/todo/parse'
import { findProject } from '@/lib/todo/quick-add'
import type { TodoList } from '@/types/todo'

// Owns its own draft so typing re-renders this bar, not the task list.
const QuickAdd = forwardRef<HTMLInputElement, { lists: TodoList[]; onAdd: (text: string) => void }>(
  function QuickAdd({ lists, onAdd }, ref) {
    const [draft, setDraft] = useState('')
    const parsed = useMemo(() => (draft.trim() ? parseTodoInput(draft) : null), [draft])
    const project = parsed ? findProject(lists, parsed.project) : undefined
    const showPreview =
      !!parsed && (parsed.hadDateToken || parsed.priority > 0 || !!project || parsed.tags.length > 0)

    function submit() {
      if (!draft.trim()) return
      onAdd(draft)
      setDraft('')
    }

    return (
      <>
        <div className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6">
          <div
            className="flex flex-shrink-0 items-center justify-center rounded-[6px]"
            style={{ width: 22, height: 22, border: '1px dashed var(--iven-grid)', color: 'var(--iven-muted)' }}
          >
            <Plus size={13} />
          </div>
          <input
            ref={ref}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && submit()}
            placeholder="Add a task…  (tomorrow 3pm #errands !p1 @SBS)"
            aria-label="Add a task"
            className="min-w-0 flex-1 bg-transparent font-inter text-[15px] outline-none"
            style={{ border: 'none', color: 'var(--iven-text)' }}
          />
          <button
            onClick={submit}
            className="rounded-lg px-4 py-[10px] font-mono text-[11px] font-semibold tracking-[1.5px]"
            style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)', border: 'none', cursor: 'pointer' }}
          >
            ADD
          </button>
        </div>

        {showPreview && parsed && (
          <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
            <span className="font-mono text-[9px] tracking-[1.5px]" style={{ color: 'var(--iven-muted)' }}>
              PARSED
            </span>
            {parsed.dueAt && <Chip>{formatDue(parsed.dueAt)}</Chip>}
            {parsed.priority > 0 && <Chip>P{parsed.priority}</Chip>}
            {project && (
              <Chip>
                {project.emoji} {project.name}
              </Chip>
            )}
            {parsed.tags.map(t => (
              <Chip key={t}>#{t}</Chip>
            ))}
          </div>
        )}
      </>
    )
  }
)

export default QuickAdd

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="rounded-full px-2 py-0.5 font-mono text-[10px]"
      style={{ background: 'var(--iven-grid)', color: 'var(--iven-text)' }}
    >
      {children}
    </span>
  )
}
