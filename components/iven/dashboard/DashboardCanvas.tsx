'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { WIDGET_MAP } from './registry'
import WidgetBody from './WidgetBody'
import { minSize } from '@/lib/dashboard/layout'
import {
  CANVAS_W, STEP, centerOffset, layoutHeight, layoutWidth, nearestFree, nudge, overlaps, resize, settle, snapMove, swap,
  swapTarget, type Box, type Guide,
} from '@/lib/dashboard/geometry'

type Mode = 'move' | 'e' | 's' | 'se'

interface Live {
  id: string
  mode: Mode
  box: Box
  guides: Guide[]
  landing: Box | null
  swapWith: string | null
}

const HANDLES: { mode: Mode; className: string; bar: string }[] = [
  { mode: 'e', className: 'right-[-7px] top-5 bottom-5 w-[14px] cursor-ew-resize', bar: 'h-9 w-[4px]' },
  { mode: 's', className: 'bottom-[-7px] left-5 right-5 h-[14px] cursor-ns-resize', bar: 'h-[4px] w-9' },
  { mode: 'se', className: 'bottom-[-8px] right-[-8px] h-6 w-6 cursor-nwse-resize', bar: 'h-3.5 w-3.5 rounded-full' },
]
const EDGE = 70

// The free-form dashboard at full size, centred in the space it has. Editing
// happens on a fixed-width canvas so a layout fits every desktop window alike.
export default function DashboardCanvas({ layout, width, editing, focusId, onChange, onRemove }: {
  layout: Box[]
  width: number
  editing: boolean
  focusId: string | null
  onChange: (next: Box[]) => void
  onRemove: (id: string) => void
}) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<(() => void) | null>(null)
  const [live, setLive] = useState<Live | null>(null)

  const canvasWidth = Math.max(layoutWidth(layout), Math.min(CANVAS_W, width))
  const offset = editing ? Math.round((width - canvasWidth) / 2) : centerOffset(layout, width)
  const height = Math.max(layoutHeight(layout), live ? live.box.y + live.box.h : 0) + (editing ? 160 : 0)

  useEffect(() => () => cancelRef.current?.(), [])
  useEffect(() => {
    if (!focusId) return
    const el = canvasRef.current?.querySelector<HTMLElement>(`[data-widget="${focusId}"]`)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focusId])

  function start(e: React.PointerEvent, base: Box, mode: Mode) {
    if (!editing || e.button !== 0 || cancelRef.current) return
    const canvas = canvasRef.current!
    const scroller = canvas.closest('main')
    const others = layout.filter(l => l.i !== base.i)
    const at = (x: number, y: number) => {
      const r = canvas.getBoundingClientRect()
      return { x: x - r.left, y: y - r.top }
    }
    const from = at(e.clientX, e.clientY)
    let pointer = { x: e.clientX, y: e.clientY, free: false }
    let latest: Live | null = null
    let frame = 0

    const update = () => {
      const p = at(pointer.x, pointer.y)
      const dx = p.x - from.x
      const dy = p.y - from.y
      if (!latest && Math.hypot(dx, dy) < 4) return
      if (mode === 'move') {
        const raw: Box = {
          ...base,
          x: Math.min(Math.max(0, base.x + dx), Math.max(0, canvasWidth - base.w)),
          y: Math.max(0, base.y + dy),
        }
        const { box, guides } = pointer.free ? { box: raw, guides: [] } : snapMove(raw, others, canvasWidth)
        const target = swapTarget(box, others)
        latest = {
          id: base.i, mode, box, guides: target ? [] : guides, swapWith: target?.i ?? null,
          landing: !target && others.some(o => overlaps(box, o)) ? nearestFree(box, others, canvasWidth) : null,
        }
      } else {
        const w = mode === 's' ? base.w : base.w + dx
        const h = mode === 'e' ? base.h : base.h + dy
        latest = {
          id: base.i, mode, landing: null, swapWith: null,
          ...resize(base, w, h, others, canvasWidth, minSize(base.i), !pointer.free),
        }
      }
      setLive(latest)
    }

    // Near the top or bottom of the window the page scrolls along with the drag.
    const tick = () => {
      if (scroller && latest) {
        const r = scroller.getBoundingClientRect()
        const over = pointer.y < r.top + EDGE ? pointer.y - r.top - EDGE : pointer.y > r.bottom - EDGE ? pointer.y - r.bottom + EDGE : 0
        if (over) {
          const before = scroller.scrollTop
          scroller.scrollTop += Math.max(-14, Math.min(14, over / 4))
          if (scroller.scrollTop !== before) update()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      pointer = { x: ev.clientX, y: ev.clientY, free: ev.altKey }
      update()
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', onKey, true)
      cancelRef.current = null
      setLive(null)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      stop()
      if (!latest) return
      const round = (b: Box): Box => ({ ...b, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })
      if (latest.swapWith) return onChange(swap(layout, base.i, latest.swapWith, minSize))
      const box = round(latest.landing ?? latest.box)
      const next = layout.map(l => (l.i === base.i ? box : l))
      onChange(mode === 'move' ? next : settle(next, [base.i]))
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.stopPropagation()
      stop()
    }
    cancelRef.current = stop
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', onKey, true)
    frame = requestAnimationFrame(tick)
  }

  function onKeyDown(e: React.KeyboardEvent, box: Box) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return onRemove(box.i)
    }
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if ((!dx && !dy) || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    const others = layout.filter(l => l.i !== box.i)
    const next = e.shiftKey
      ? resize(box, box.w + dx * STEP, box.h + dy * STEP, others, canvasWidth, minSize(box.i), false).box
      : nudge(box, dx, dy, others, canvasWidth)
    if (next.x === box.x && next.y === box.y && next.w === box.w && next.h === box.h) return
    const all = layout.map(l => (l.i === box.i ? next : l))
    onChange(e.shiftKey ? settle(all, [box.i]) : all)
  }

  return (
    <div ref={canvasRef} className="relative" style={{ height, width: canvasWidth, marginLeft: editing ? offset : undefined }}>
      {editing && (
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-3 rounded-[26px]"
          style={{
            border: '1px solid var(--iven-hair)',
            backgroundImage: 'radial-gradient(var(--iven-grid) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            backgroundPosition: '0 0',
            opacity: 0.6,
          }}
        />
      )}

      {live?.landing && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-[5] rounded-[18px]"
          style={{
            left: live.landing.x, top: live.landing.y, width: live.landing.w, height: live.landing.h,
            border: '2px dashed var(--iven-accent)', background: 'color-mix(in srgb, var(--iven-accent) 14%, transparent)',
          }}
        />
      )}

      {layout.map(saved => {
        const def = WIDGET_MAP[saved.i]
        if (!def) return null
        const active = live?.id === saved.i
        const box = active ? live.box : saved
        const target = live?.swapWith === saved.i
        return (
          <div
            key={saved.i}
            data-widget={saved.i}
            role={editing ? 'group' : undefined}
            aria-label={editing ? `${def.label}. Arrow keys move it, Shift and arrow keys resize it, Delete removes it.` : undefined}
            tabIndex={editing ? 0 : undefined}
            onPointerDown={editing ? e => start(e, saved, 'move') : undefined}
            onKeyDown={editing ? e => onKeyDown(e, saved) : undefined}
            className={`group absolute rounded-[18px] ${editing ? 'td-focus select-none' : ''} ${editing && !active ? 'dash-glide' : ''}`}
            style={{
              left: box.x + (editing ? 0 : offset),
              top: box.y,
              width: box.w,
              height: box.h,
              zIndex: active ? 20 : undefined,
              touchAction: editing ? 'none' : undefined,
              cursor: editing ? (active && live.mode === 'move' ? 'grabbing' : 'grab') : undefined,
              boxShadow: active
                ? '0 0 0 2px var(--iven-accent), 0 22px 48px rgba(0,0,0,0.26)'
                : target ? '0 0 0 3px var(--iven-accent)' : undefined,
              opacity: active && live.mode === 'move' ? 0.94 : undefined,
            }}
          >
            <div inert={editing} className="dash-fill h-full w-full overflow-hidden rounded-[18px]">
              <WidgetBody id={saved.i} />
            </div>

            {active && live.swapWith && (
              <div
                className="absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[14px] font-semibold"
                style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
              >
                Swap with {WIDGET_MAP[live.swapWith].label}
              </div>
            )}

            {editing && !live && (
              <button
                onPointerDown={e => e.stopPropagation()}
                onClick={() => onRemove(saved.i)}
                aria-label={`Remove ${def.label}`}
                className="td-focus absolute -right-3 -top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110"
                style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)', boxShadow: '0 2px 8px rgba(0,0,0,0.25)' }}
              >
                <X size={15} strokeWidth={2.4} />
              </button>
            )}

            {editing && (!live || active) && HANDLES.map(h => (
              <div
                key={h.mode}
                data-handle={h.mode}
                onPointerDown={e => {
                  e.stopPropagation()
                  start(e, saved, h.mode)
                }}
                className={`absolute z-10 flex items-center justify-center ${h.className}`}
                style={{ touchAction: 'none' }}
              >
                <span
                  className={`rounded-full transition-opacity ${h.bar} ${h.mode === 'se' ? '' : 'opacity-0 group-hover:opacity-100 group-focus:opacity-100'}`}
                  style={{ background: 'var(--iven-accent)', boxShadow: '0 0 0 2px var(--iven-bg)' }}
                />
              </div>
            ))}
          </div>
        )
      })}

      {live?.guides.map(g => (
        <div
          key={g.axis}
          aria-hidden
          className="pointer-events-none absolute z-30"
          style={g.axis === 'x'
            ? { left: g.at, top: -12, bottom: 0, width: 1, background: 'var(--iven-accent)' }
            : { top: g.at, left: -12, right: -12, height: 1, background: 'var(--iven-accent)' }}
        />
      ))}
    </div>
  )
}
