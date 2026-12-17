'use client'

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type MutableRefObject } from 'react'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force'
import { select } from 'd3-selection'
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import type { VaultEdge, VaultNode } from '@/types/compute-node'
import { useIvenColors } from '@/components/health/useIvenColors'

type SimNode = VaultNode & SimulationNodeDatum
type SimLink = SimulationLinkDatum<SimNode>

export interface VaultGraphHandle {
  focus: (id: string) => void
  resetLayout: () => void
  fit: () => void
}

interface Props {
  nodes: VaultNode[]
  edges: VaultEdge[]
  selectedId: string | null
  colorFor: (node: VaultNode) => string
  onSelect: (node: VaultNode) => void
  // next/dynamic doesn't forward refs, so the handle comes in as a prop.
  handleRef: MutableRefObject<VaultGraphHandle | null>
}

const radius = (n: VaultNode) => Math.min(18, 3.5 + Math.sqrt(n.degree) * 2.3)

export default function VaultGraph({ nodes, edges, selectedId, colorFor, onSelect, handleRef }: Props) {
  const colors = useIvenColors()
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null)
  const simNodesRef = useRef<SimNode[]>([])
  const simLinksRef = useRef<SimLink[]>([])
  const positionsRef = useRef(new Map<string, { x: number; y: number; fx?: number | null; fy?: number | null }>())
  const transformRef = useRef<ZoomTransform>(zoomIdentity)
  const zoomRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null)
  const sizeRef = useRef({ w: 800, h: 560 })
  const hoverRef = useRef<string | null>(null)
  const dragRef = useRef<{ node: SimNode; startX: number; startY: number; moved: boolean } | null>(null)
  const frameRef = useRef<number | null>(null)
  const drawRef = useRef<() => void>(() => {})
  const [cursor, setCursor] = useState<'default' | 'pointer' | 'grabbing'>('default')
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  )

  const neighbors = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const e of edges) {
      if (!map.has(e.source)) map.set(e.source, new Set())
      if (!map.has(e.target)) map.set(e.target, new Set())
      map.get(e.source)!.add(e.target)
      map.get(e.target)!.add(e.source)
    }
    return map
  }, [edges])

  const requestDraw = useCallback(() => {
    if (frameRef.current != null) return
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      drawRef.current()
    })
  }, [])

  drawRef.current = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const { w, h } = sizeRef.current
    const t = transformRef.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.translate(t.x, t.y)
    ctx.scale(t.k, t.k)

    const focusId = hoverRef.current ?? selectedId
    const near = focusId ? neighbors.get(focusId) ?? new Set<string>() : null
    const lit = (id: string) => !near || id === focusId || near.has(id)

    ctx.lineWidth = 1 / Math.max(0.6, t.k)
    for (const l of simLinksRef.current) {
      const s = l.source as SimNode
      const d = l.target as SimNode
      if (s.x == null || d.x == null) continue
      const on = !!focusId && (s.id === focusId || d.id === focusId)
      ctx.globalAlpha = near ? (on ? 0.95 : 0.06) : 0.5
      ctx.strokeStyle = on ? colors.accent : colors.grid
      ctx.beginPath()
      ctx.moveTo(s.x, s.y!)
      ctx.lineTo(d.x, d.y!)
      ctx.stroke()
    }

    for (const n of simNodesRef.current) {
      if (n.x == null) continue
      const r = radius(n)
      ctx.globalAlpha = lit(n.id) ? 1 : 0.15
      ctx.beginPath()
      ctx.arc(n.x, n.y!, r, 0, Math.PI * 2)
      if (n.ghost) {
        ctx.fillStyle = colors.surface
        ctx.fill()
        ctx.setLineDash([2, 2])
        ctx.strokeStyle = colors.muted
        ctx.lineWidth = 1 / Math.max(0.6, t.k)
        ctx.stroke()
        ctx.setLineDash([])
      } else {
        ctx.fillStyle = colorFor(n)
        ctx.fill()
      }
      if (n.id === selectedId) {
        ctx.lineWidth = 2.2 / t.k
        ctx.strokeStyle = colors.text
        ctx.beginPath()
        ctx.arc(n.x, n.y!, r + 3 / t.k, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    // Canvas can't read CSS variables, so take the page's resolved font.
    const fontFamily = getComputedStyle(ctx.canvas).fontFamily
    const fontPx = 11 / Math.max(0.75, Math.min(t.k, 2.2))
    ctx.font = `500 ${fontPx}px ${fontFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    for (const n of simNodesRef.current) {
      if (n.x == null) continue
      const show = n.id === focusId || (near?.has(n.id) ?? false) || t.k >= 1.25 || n.degree >= 8
      if (!show) continue
      ctx.globalAlpha = lit(n.id) ? (n.ghost ? 0.7 : 0.95) : 0.12
      ctx.fillStyle = colors.text
      ctx.fillText(n.title, n.x, n.y! + radius(n) + 3 / t.k)
    }
    ctx.globalAlpha = 1
  }

  useEffect(() => {
    requestDraw()
  }, [colors, selectedId, colorFor, requestDraw])

  const toCanvasPoint = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const [x, y] = transformRef.current.invert([clientX - rect.left, clientY - rect.top])
    return { x, y }
  }, [])

  const hitTest = useCallback(
    (clientX: number, clientY: number): SimNode | null => {
      const { x, y } = toCanvasPoint(clientX, clientY)
      let best: SimNode | null = null
      let bestDist = Infinity
      const slop = 6 / transformRef.current.k
      for (const n of simNodesRef.current) {
        if (n.x == null) continue
        const d = Math.hypot(n.x - x, n.y! - y)
        if (d <= radius(n) + slop && d < bestDist) {
          best = n
          bestDist = d
        }
      }
      return best
    },
    [toCanvasPoint]
  )

  const animateTo = useCallback(
    (target: ZoomTransform) => {
      const canvas = canvasRef.current
      const z = zoomRef.current
      if (!canvas || !z) return
      const from = transformRef.current
      if (reducedMotion) {
        select(canvas).call(z.transform, target)
        return
      }
      const start = performance.now()
      const dur = 420
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / dur)
        const e = 1 - Math.pow(1 - p, 3)
        const k = from.k + (target.k - from.k) * e
        const x = from.x + (target.x - from.x) * e
        const y = from.y + (target.y - from.y) * e
        select(canvas).call(z.transform, zoomIdentity.translate(x, y).scale(k))
        if (p < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    },
    [reducedMotion]
  )

  const fit = useCallback(() => {
    const ns = simNodesRef.current.filter(n => n.x != null)
    if (ns.length === 0) return
    const xs = ns.map(n => n.x!)
    const ys = ns.map(n => n.y!)
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const { w, h } = sizeRef.current
    const k = Math.min(2, 0.88 / Math.max((maxX - minX + 60) / w, (maxY - minY + 60) / h))
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    animateTo(zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k))
  }, [animateTo])

  useImperativeHandle(
    handleRef,
    () => ({
      focus(id: string) {
        const n = simNodesRef.current.find(x => x.id === id)
        if (!n || n.x == null) return
        const { w, h } = sizeRef.current
        const k = Math.max(1.4, transformRef.current.k)
        animateTo(zoomIdentity.translate(w / 2 - n.x * k, h / 2 - n.y! * k).scale(k))
      },
      resetLayout() {
        for (const n of simNodesRef.current) {
          n.fx = null
          n.fy = null
        }
        positionsRef.current.clear()
        simRef.current?.alpha(1).restart()
        setTimeout(fit, reducedMotion ? 0 : 900)
      },
      fit,
    }),
    [animateTo, fit, reducedMotion]
  )

  // Rebuild the simulation when the visible set changes, keeping each node
  // where it was so filters don't reshuffle the whole map.
  useEffect(() => {
    const prev = positionsRef.current
    for (const n of simNodesRef.current) prev.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, fx: n.fx, fy: n.fy })
    const { w, h } = sizeRef.current
    const simNodes: SimNode[] = nodes.map(n => {
      const p = prev.get(n.id)
      return p
        ? { ...n, x: p.x, y: p.y, fx: p.fx, fy: p.fy }
        : { ...n, x: w / 2 + (Math.random() - 0.5) * 200, y: h / 2 + (Math.random() - 0.5) * 200 }
    })
    const ids = new Set(simNodes.map(n => n.id))
    const simLinks: SimLink[] = edges.filter(e => ids.has(e.source) && ids.has(e.target)).map(e => ({ ...e }))
    simNodesRef.current = simNodes
    simLinksRef.current = simLinks

    simRef.current?.stop()
    const fresh = prev.size === 0
    const sim = forceSimulation<SimNode>(simNodes)
      .force('link', forceLink<SimNode, SimLink>(simLinks).id(d => d.id).distance(l => 34 + radius(l.target as SimNode) * 2.5).strength(0.45))
      .force('charge', forceManyBody<SimNode>().strength(n => -90 - radius(n) * 14).distanceMax(420))
      .force('collide', forceCollide<SimNode>(n => radius(n) + 5))
      .force('center', forceCenter(w / 2, h / 2).strength(0.05))
      .force('x', forceX<SimNode>(w / 2).strength(0.035))
      .force('y', forceY<SimNode>(h / 2).strength(0.035))
      .alpha(fresh ? 1 : 0.35)
      .on('tick', requestDraw)
    simRef.current = sim

    if (reducedMotion) {
      sim.stop()
      for (let i = 0; i < 300; i++) sim.tick()
      requestDraw()
    }
    if (fresh) {
      if (reducedMotion) fit()
      else setTimeout(fit, 1100)
    }
    return () => {
      sim.stop()
    }
  }, [nodes, edges, requestDraw, reducedMotion, fit])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      sizeRef.current = { w: rect.width, h: rect.height }
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      requestDraw()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    // Node drags are handled below, so zoom/pan ignores gestures that start on a node.
    const z = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.15, 6])
      .filter((event: MouseEvent | TouchEvent | WheelEvent) => {
        if (event.type === 'wheel') return true
        if (event.type === 'dblclick') return false
        const pt = 'touches' in event ? event.touches[0] : (event as MouseEvent)
        if (!pt) return true
        if ('touches' in event && event.touches.length > 1) return true
        return !hitTest(pt.clientX, pt.clientY)
      })
      .on('zoom', ev => {
        transformRef.current = ev.transform
        requestDraw()
      })
    zoomRef.current = z
    select(canvas).call(z)

    return () => {
      ro.disconnect()
      select(canvas).on('.zoom', null)
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current)
    }
  }, [hitTest, requestDraw])

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const n = hitTest(e.clientX, e.clientY)
    if (!n) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { node: n, startX: e.clientX, startY: e.clientY, moved: false }
    setCursor('grabbing')
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (drag) {
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return
      drag.moved = true
      const { x, y } = toCanvasPoint(e.clientX, e.clientY)
      drag.node.fx = x
      drag.node.fy = y
      if (reducedMotion) {
        drag.node.x = x
        drag.node.y = y
        requestDraw()
      } else {
        simRef.current?.alphaTarget(0.25).restart()
      }
      return
    }
    const n = hitTest(e.clientX, e.clientY)
    const id = n?.id ?? null
    if (id !== hoverRef.current) {
      hoverRef.current = id
      setCursor(n ? 'pointer' : 'default')
      requestDraw()
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    e.currentTarget.releasePointerCapture(e.pointerId)
    simRef.current?.alphaTarget(0)
    setCursor('pointer')
    if (!drag.moved) onSelect(drag.node)
  }

  const onPointerLeave = () => {
    if (dragRef.current) return
    if (hoverRef.current) {
      hoverRef.current = null
      setCursor('default')
      requestDraw()
    }
  }

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Mind map of ${nodes.length} vault notes and ${edges.length} links. Use the search box to open a note.`}
        style={{ cursor, touchAction: 'none', display: 'block' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
      />
    </div>
  )
}
