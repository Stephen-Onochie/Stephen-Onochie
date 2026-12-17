import { describe, expect, it } from 'vitest'
import {
  CANVAS_W, GAP, centerOffset, firstFree, hasOverlap, nearestFree, nudge, resize, settle, snapMove, swap, tidy,
  type Box,
} from './geometry'

const min = () => ({ w: 240, h: 140 })
const box = (i: string, x: number, y: number, w: number, h: number): Box => ({ i, x, y, w, h })
const find = (boxes: Box[], i: string) => boxes.find(b => b.i === i)!

// A real hand-drawn layout, with its near-misses and overlaps.
const drawn = [
  box('clock', 0, 0, 1290.5, 243.9), box('todo', 0, 245.3, 633.1, 202.3), box('stocks', 0, 453.9, 630.8, 200),
  box('timer', 642.3, 247.4, 649.3, 200), box('weather', 647, 445.8, 641.6, 197.8),
  box('steps', 647.8, 629.4, 636, 300), box('recovery', 0, 784.4, 636, 300),
  box('reading', 0, 594.4, 639.7, 173.8), box('traffic', 0, 1100.4, 636, 280),
]

describe('tidy', () => {
  it('lines up a hand-drawn layout without overlaps, in the same order', () => {
    const t = tidy(drawn, min)
    expect(hasOverlap(drawn)).toBe(true)
    expect(hasOverlap(t)).toBe(false)
    expect(find(t, 'clock')).toMatchObject({ x: 0, y: 0, w: CANVAS_W })
    expect(find(t, 'todo')).toMatchObject({ x: 0, w: 636 })
    expect(find(t, 'timer')).toMatchObject({ x: 652, w: 636, y: find(t, 'todo').y })
    const left = ['todo', 'stocks', 'reading', 'recovery', 'traffic'].map(i => find(t, i))
    left.slice(1).forEach((b, n) => expect(b.y).toBe(left[n].y + left[n].h + GAP))
  })
  it('changes nothing the second time', () => {
    const t = tidy(drawn, min)
    expect(tidy(t, min)).toEqual(t)
  })
})

describe('centerOffset', () => {
  it('centres what is drawn, not the canvas', () => {
    expect(centerOffset([box('a', 100, 0, 400, 200)], 1000)).toBe(200)
    expect(centerOffset([], 1000)).toBe(0)
  })
})

describe('moving', () => {
  const a = box('a', 0, 0, 400, 200)
  it('snaps one gap away from a neighbour', () => {
    expect(snapMove(box('b', 421, 5, 400, 200), [a], CANVAS_W).box).toMatchObject({ x: 416, y: 0 })
  })
  it('leaves a widget alone when nothing is near', () => {
    const r = snapMove(box('b', 700, 333, 300, 150), [a], CANVAS_W)
    expect(r.box).toMatchObject({ x: 700, y: 333 })
    expect(r.guides).toEqual([])
  })
  it('slides a drop to the nearest open spot', () => {
    expect(nearestFree(box('b', 350, 0, 400, 200), [a], CANVAS_W)).toMatchObject({ x: 416, y: 0 })
  })
  it('steps over a widget in the way with the arrow keys', () => {
    expect(nudge(box('b', 0, 208, 400, 200), 0, -1, [a], CANVAS_W)).toMatchObject({ y: 200 })
    expect(nudge(box('b', 0, 200, 400, 200), 0, 1, [box('a', 0, 400, 400, 200)], CANVAS_W)).toMatchObject({ y: 600 })
  })
  it('stays put when the arrow key would leave the canvas', () => {
    expect(nudge(box('b', 0, 200, 400, 200), 0, -1, [a], CANVAS_W)).toMatchObject({ y: 200 })
    expect(nudge(box('b', 400, 0, 400, 200), -1, 0, [a], CANVAS_W)).toMatchObject({ x: 400 })
  })
})

describe('resizing', () => {
  const a = box('a', 0, 0, 400, 200)
  const r = box('r', 600, 0, 400, 200)
  const below = box('below', 0, 216, 400, 200)
  it('stops at the neighbour on the right and at the minimum', () => {
    expect(resize(a, 900, 200, [r], CANVAS_W, min()).box.w).toBe(584)
    expect(resize(a, 10, 10, [r], CANVAS_W, min()).box).toMatchObject({ w: 240, h: 140 })
  })
  it('makes room below', () => {
    const next = settle([{ ...a, h: 300 }, r, below], ['a'])
    expect(find(next, 'below').y).toBe(316)
    expect(find(next, 'r')).toEqual(r)
  })
})

describe('adding and swapping', () => {
  it('fills a gap before going to the bottom', () => {
    const boxes = [box('a', 0, 0, 636, 200), box('b', 0, 216, CANVAS_W, 200)]
    expect(firstFree(box('n', 0, 0, 636, 200), boxes, CANVAS_W)).toMatchObject({ x: 652, y: 0 })
    expect(firstFree(box('n', 0, 0, 636, 300), boxes, CANVAS_W)).toMatchObject({ x: 0, y: 432 })
  })
  it('trades places and sizes', () => {
    const s = swap([box('a', 0, 0, 400, 200), box('b', 416, 0, 500, 300)], 'a', 'b', min)
    expect(find(s, 'a')).toEqual(box('a', 416, 0, 500, 300))
    expect(find(s, 'b')).toEqual(box('b', 0, 0, 400, 200))
  })
})
