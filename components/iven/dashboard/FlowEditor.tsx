'use client'

import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Minus, Plus } from 'lucide-react'
import { WIDGETS, WIDGET_MAP } from './registry'

const ROW = 'flex min-h-[56px] items-center gap-1 rounded-2xl px-2 text-[16px]'
const ICON = 'td-focus flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl'

function Row({ id, onRemove }: { id: string; onRemove: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const { label } = WIDGET_MAP[id]
  return (
    <li
      ref={setNodeRef}
      className={ROW}
      style={{
        transform: CSS.Translate.toString(transform), transition,
        background: 'var(--iven-raised)', border: '1px solid var(--iven-hair)',
        boxShadow: isDragging ? '0 12px 28px rgba(0,0,0,0.22)' : undefined,
        position: 'relative', zIndex: isDragging ? 10 : undefined,
      }}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${label}`}
        className={`${ICON} cursor-grab`}
        style={{ color: 'var(--iven-soft)', touchAction: 'none' }}
      >
        <GripVertical size={20} />
      </button>
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      <button onClick={() => onRemove(id)} aria-label={`Remove ${label}`} className={ICON} style={{ color: 'var(--iven-late)' }}>
        <Minus size={20} />
      </button>
    </li>
  )
}

// Phones and iPads stack the widgets, so there the layout is a list to sort.
export default function FlowEditor({ order, onReorder, onAdd, onRemove }: {
  order: string[]
  onReorder: (next: string[]) => void
  onAdd: (id: string) => void
  onRemove: (id: string) => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const available = WIDGETS.filter(w => !order.includes(w.id))

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) onReorder(arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id))))
  }

  return (
    <div className="mx-auto max-w-[560px]" style={{ color: 'var(--iven-text)' }}>
      <p className="mb-4 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
        This order is for phones and iPads. Adding or removing a widget changes your Mac too.
      </p>
      <DndContext id="dashboard-flow" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ul className="m-0 grid list-none gap-2 p-0">
            {order.map(id => <Row key={id} id={id} onRemove={onRemove} />)}
          </ul>
        </SortableContext>
      </DndContext>
      {available.length > 0 && (
        <>
          <h2 className="mb-2 mt-7 text-[15px] font-semibold">Add a widget</h2>
          <ul className="m-0 grid list-none gap-2 p-0">
            {available.map(w => (
              <li key={w.id}>
                <button onClick={() => onAdd(w.id)} className={`${ROW} td-focus w-full text-left`} style={{ border: '1px dashed var(--iven-border)' }}>
                  <span className={ICON} style={{ color: 'var(--iven-soft)' }}><Plus size={20} /></span>
                  {w.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
