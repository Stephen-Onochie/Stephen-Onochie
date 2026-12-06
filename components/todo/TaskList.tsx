'use client'

import { useMemo } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { ChevronDown, ChevronRight } from 'lucide-react'
import TaskRow, { type TaskRowProps } from '@/components/todo/TaskRow'
import { childrenByParent, positionForMove, type ViewSelection } from '@/lib/todo/selectors'
import type { Tag, Todo } from '@/types/todo'

type Handlers = Pick<
  TaskRowProps,
  'onToggle' | 'onEdit' | 'onPin' | 'onRemove' | 'onAcceptTriage' | 'onDismissTriage'
>

// Focus (pinned), the drag-reorderable active stream, and a collapsible Done
// section for one view.
export default function TaskList({
  selection,
  todos,
  tags,
  taskTagMap,
  handlers,
  doneOpen,
  onToggleDone,
  onReorder,
  footer,
}: {
  selection: ViewSelection
  todos: Todo[]
  tags: Tag[]
  taskTagMap: Record<string, string[]>
  handlers: Handlers
  doneOpen: boolean
  onToggleDone: () => void
  onReorder: (id: string, position: number) => void
  footer?: React.ReactNode
}) {
  const { pinned, active, done } = selection
  const kids = useMemo(() => childrenByParent(todos), [todos])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return
    const position = positionForMove(active, String(e.active.id), String(e.over.id))
    if (position !== null) onReorder(String(e.active.id), position)
  }

  function row(task: Todo, sortable = false) {
    const children = kids.get(task.id)
    return (
      <TaskRow
        key={task.id}
        task={task}
        tags={tags}
        tagIds={taskTagMap[task.id]}
        kidsTotal={children?.length ?? 0}
        kidsDone={children?.filter(k => k.completed).length ?? 0}
        sortable={sortable}
        {...handlers}
      />
    )
  }

  return (
    <>
      {pinned.length > 0 && (
        <>
          <SectionLabel>FOCUS</SectionLabel>
          {pinned.map(t => row(t))}
        </>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={active.map(t => t.id)} strategy={verticalListSortingStrategy}>
          {active.map(t => row(t, true))}
        </SortableContext>
      </DndContext>

      {done.length > 0 && (
        <>
          <button
            onClick={onToggleDone}
            aria-expanded={doneOpen}
            className="flex w-full items-center gap-2 px-4 pb-2 pt-4 font-mono text-[9px] tracking-[2px] sm:px-6"
            style={{ color: 'var(--iven-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            {doneOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            DONE · {done.length}
          </button>
          {doneOpen && done.map(t => row(t))}
          {doneOpen && footer}
        </>
      )}
    </>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-4 pb-1 pt-4 font-mono text-[9px] tracking-[2px] sm:px-6" style={{ color: 'var(--iven-accent)' }}>
      {children}
    </div>
  )
}
