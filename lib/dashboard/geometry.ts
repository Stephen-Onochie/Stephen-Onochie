import type { DashboardWidgetLayout } from '@/types/health'

// Pure geometry for the free-form dashboard. Nothing here moves a widget the
// user didn't touch, except where a resize or swap would leave two overlapping.

export type Box = DashboardWidgetLayout
export type MinSize = (id: string) => { w: number; h: number }
export interface Guide { axis: 'x' | 'y'; at: number }

export const GAP = 16
export const CANVAS_W = 1288
export const STEP = 8
const COL = (CANVAS_W + GAP) / 12
const SNAP = 8

export const right = (b: Box) => b.x + b.w
export const bottom = (b: Box) => b.y + b.h
export const layoutWidth = (boxes: Box[]) => Math.max(0, ...boxes.map(right))
export const layoutHeight = (boxes: Box[]) => Math.max(0, ...boxes.map(bottom))

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi))
const sharesX = (a: Box, b: Box) => a.x < right(b) && b.x < right(a)
const sharesY = (a: Box, b: Box) => a.y < bottom(b) && b.y < bottom(a)
export const overlaps = (a: Box, b: Box) => sharesX(a, b) && sharesY(a, b)
const isFree = (b: Box, others: Box[]) => !others.some(o => overlaps(b, o))

export function hasOverlap(boxes: Box[]): boolean {
  return boxes.some((a, i) => !isFree(a, boxes.slice(i + 1)))
}

// How far to shift the drawing so it sits in the middle of `width`.
export function centerOffset(boxes: Box[], width: number): number {
  if (!boxes.length) return 0
  const left = Math.min(...boxes.map(b => b.x))
  return Math.round((width - (layoutWidth(boxes) - left)) / 2 - left)
}

// Line everything up on twelve columns and close the gaps, keeping the order.
export function tidy(boxes: Box[], min: MinSize): Box[] {
  const cols = Math.max(12, Math.round((layoutWidth(boxes) + GAP) / COL))
  const placed = new Map<string, Box>()
  const ordered = [...boxes].sort((a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x)
  for (const b of ordered) {
    const m = min(b.i)
    const span = clamp(Math.round((b.w + GAP) / COL), Math.ceil((m.w + GAP) / COL), cols)
    const start = clamp(Math.round(b.x / COL), 0, cols - span)
    const x = Math.round(start * COL)
    const next: Box = {
      i: b.i, x, y: 0,
      w: Math.round((start + span) * COL) - GAP - x,
      h: Math.max(m.h, Math.round(b.h / STEP) * STEP),
    }
    next.y = Math.max(0, ...[...placed.values()].filter(o => sharesX(o, next)).map(o => bottom(o) + GAP))
    placed.set(b.i, next)
  }
  return boxes.map(b => placed.get(b.i)!)
}

// After a resize or swap: keep `fixedIds` where they are and slide whatever
// they now cover down, along with anything that in turn lands on.
export function settle(boxes: Box[], fixedIds: string[]): Box[] {
  const done = boxes.filter(b => fixedIds.includes(b.i))
  const rest = boxes.filter(b => !fixedIds.includes(b.i)).sort((a, b) => a.y - b.y)
  for (const b of rest) {
    const next = { ...b }
    for (let hit = done.find(o => overlaps(next, o)); hit; hit = done.find(o => overlaps(next, o))) {
      next.y = bottom(hit) + GAP
    }
    done.push(next)
  }
  return boxes.map(b => done.find(d => d.i === b.i)!)
}

// The closest open spot to where `box` was dropped. Its neighbours stay put.
export function nearestFree(box: Box, others: Box[], width: number): Box {
  if (isFree(box, others)) return box
  const xs = [box.x, 0, width - box.w, ...others.flatMap(o => [right(o) + GAP, o.x - GAP - box.w, o.x])]
  const ys = [box.y, 0, ...others.flatMap(o => [bottom(o) + GAP, o.y - GAP - box.h, o.y])]
  let best: Box | null = null
  let bestDistance = Infinity
  for (const x of xs) {
    if (x < 0 || x + box.w > width) continue
    for (const y of ys) {
      if (y < 0) continue
      const distance = Math.hypot(x - box.x, y - box.y)
      const candidate = { ...box, x, y }
      if (distance < bestDistance && isFree(candidate, others)) {
        best = candidate
        bestDistance = distance
      }
    }
  }
  return best ?? { ...box, x: 0, y: layoutHeight(others) + GAP }
}

// Where a newly added widget goes: the highest gap it fits in, else the bottom.
export function firstFree(box: Box, others: Box[], width: number): Box {
  const xs = [0, ...others.flatMap(o => [o.x, right(o) + GAP])]
  const ys = [0, ...others.map(o => bottom(o) + GAP)]
  const spots = ys.flatMap(y => xs.map(x => ({ ...box, x, y }))).sort((a, b) => a.y - b.y || a.x - b.x)
  return spots.find(s => right(s) <= width && isFree(s, others))
    ?? { ...box, x: 0, y: others.length ? layoutHeight(others) + GAP : 0 }
}

// Dropping a widget squarely on another trades places, sizes included.
export function swapTarget(box: Box, others: Box[]): Box | undefined {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  return others.find(o => cx > o.x && cx < right(o) && cy > o.y && cy < bottom(o))
}

export function swap(boxes: Box[], a: string, b: string, min: MinSize): Box[] {
  const A = boxes.find(x => x.i === a)!
  const B = boxes.find(x => x.i === b)!
  const into = (id: string, slot: Box): Box =>
    ({ ...slot, i: id, w: Math.max(slot.w, min(id).w), h: Math.max(slot.h, min(id).h) })
  const next = boxes.map(x => (x.i === a ? into(a, B) : x.i === b ? into(b, A) : x))
  return settle(next, [a])
}

function closest(points: { from: number; to: number }[], limit = SNAP) {
  let best: { from: number; to: number } | null = null
  for (const p of points) {
    const d = Math.abs(p.to - p.from)
    if (d <= limit && (!best || d < Math.abs(best.to - best.from))) best = p
  }
  return best
}

// Magnets while moving: edges of other widgets, one gap away from them, and the
// canvas sides and centre.
export function snapMove(box: Box, others: Box[], width: number): { box: Box; guides: Guide[] } {
  const guides: Guide[] = []
  const x = closest([
    { from: box.x, to: 0 },
    { from: right(box), to: width },
    { from: box.x + box.w / 2, to: width / 2 },
    ...others.flatMap(o => [
      { from: box.x, to: o.x }, { from: right(box), to: right(o) },
      { from: box.x, to: right(o) + GAP }, { from: right(box), to: o.x - GAP },
    ]),
  ])
  const y = closest([
    { from: box.y, to: 0 },
    ...others.flatMap(o => [
      { from: box.y, to: o.y }, { from: bottom(box), to: bottom(o) },
      { from: box.y, to: bottom(o) + GAP }, { from: bottom(box), to: o.y - GAP },
    ]),
  ])
  if (x) guides.push({ axis: 'x', at: x.to })
  if (y) guides.push({ axis: 'y', at: y.to })
  return { box: { ...box, x: box.x + (x ? x.to - x.from : 0), y: box.y + (y ? y.to - y.from : 0) }, guides }
}

// Widening stops at the neighbour on the right; growing taller is free, and
// settle() makes room below once the resize ends.
export function resize(
  base: Box, w: number, h: number, others: Box[], width: number, min: { w: number; h: number }, magnets = true,
): { box: Box; guides: Guide[] } {
  const guides: Guide[] = []
  const limit = Math.min(width, ...others.filter(o => sharesY(base, o) && o.x >= right(base)).map(o => o.x - GAP))
  let r = base.x + w
  let b = base.y + h
  if (magnets) {
    const sx = closest([limit, ...others.flatMap(o => [right(o), o.x - GAP])].map(to => ({ from: r, to })))
    const sy = closest(others.flatMap(o => [bottom(o), o.y - GAP]).map(to => ({ from: b, to })))
    if (sx && w !== base.w) { r = sx.to; guides.push({ axis: 'x', at: r }) }
    if (sy && h !== base.h) { b = sy.to; guides.push({ axis: 'y', at: b }) }
  }
  return {
    box: { ...base, w: clamp(r - base.x, min.w, Math.max(base.w, limit - base.x)), h: Math.max(min.h, b - base.y) },
    guides,
  }
}

// Arrow keys: one step, or as many as it takes to clear whatever is in the way.
export function nudge(box: Box, dx: number, dy: number, others: Box[], width: number): Box {
  const end = layoutHeight(others) + GAP
  for (let n = 1; ; n++) {
    const next = { ...box, x: box.x + dx * STEP * n, y: box.y + dy * STEP * n }
    if (next.x < 0 || right(next) > width || next.y < 0 || next.y > Math.max(end, box.y + STEP)) return box
    if (isFree(next, others)) return next
  }
}
