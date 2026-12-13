'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Maximize2, RefreshCw, RotateCcw, Search } from 'lucide-react'
import type { VaultGraph as VaultGraphData, VaultNode } from '@/types/compute-node'
import type { VaultGraphHandle } from './VaultGraph'
import NotePreview from './NotePreview'
import EmptyState from './EmptyState'
import { useIvenColors } from '@/components/health/useIvenColors'
import { formatAgo } from '@/lib/compute-node/metrics'

const VaultGraph = dynamic(() => import('./VaultGraph'), { ssr: false })

const FOLDER_COLORS: Record<string, string> = {
  Endeavors: '#5E7A4E',
  'Daily Summaries': '#5B7A99',
  root: '#A0634A',
}
const EXTRA_COLORS = ['#8A6FA8', '#4F8C88', '#B07A3A', '#7A8450']
const DAILY = 'Daily Summaries'

export default function VaultView({ onOpenSettings }: { onOpenSettings: () => void }) {
  const colors = useIvenColors()
  const [graph, setGraph] = useState<VaultGraphData | null>(null)
  const [error, setError] = useState<{ message: string; needsToken: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [showGhosts, setShowGhosts] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<VaultNode | null>(null)
  const graphRef = useRef<VaultGraphHandle | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/compute-node/vault', { cache: 'no-store' })
      const body = await r.json()
      if (!r.ok) {
        setError({ message: body.error ?? `Error ${r.status}`, needsToken: r.status === 409 || /token/i.test(body.error ?? '') })
        return
      }
      setGraph(body as VaultGraphData)
      setError(null)
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : String(e), needsToken: false })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const folders = useMemo(() => {
    if (!graph) return []
    const counts = new Map<string, number>()
    for (const n of graph.nodes) if (!n.ghost) counts.set(n.folder, (counts.get(n.folder) ?? 0) + 1)
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
  }, [graph])

  const colorFor = useCallback(
    (n: VaultNode) => {
      if (n.folder === 'SBS Digital LLC') return colors.accent
      if (FOLDER_COLORS[n.folder]) return FOLDER_COLORS[n.folder]
      const idx = folders.findIndex(([f]) => f === n.folder)
      return EXTRA_COLORS[Math.max(0, idx) % EXTRA_COLORS.length]
    },
    [colors.accent, folders]
  )

  const visible = useMemo(() => {
    if (!graph) return { nodes: [], edges: [] }
    const nodes = graph.nodes.filter(n => (n.ghost ? showGhosts : !hidden.has(n.folder)))
    const ids = new Set(nodes.map(n => n.id))
    return { nodes, edges: graph.edges.filter(e => ids.has(e.source) && ids.has(e.target)) }
  }, [graph, hidden, showGhosts])

  const byId = useMemo(() => new Map((graph?.nodes ?? []).map(n => [n.id, n])), [graph])

  const resolveLink = useCallback(
    (target: string): VaultNode | undefined => {
      const t = target.trim().toLowerCase().replace(/\.md$/, '')
      return (
        graph?.nodes.find(n => n.path?.toLowerCase().replace(/\.md$/, '') === t) ??
        graph?.nodes.find(n => n.title.toLowerCase() === t) ??
        graph?.nodes.find(n => n.aliases.some(a => a.toLowerCase() === t)) ??
        byId.get(`ghost:${t}`)
      )
    },
    [graph, byId]
  )

  const backlinks = useMemo(() => {
    if (!graph || !selected) return []
    const out: VaultNode[] = []
    for (const e of graph.edges) {
      if (e.source === selected.id) out.push(byId.get(e.target)!)
      else if (e.target === selected.id) out.push(byId.get(e.source)!)
    }
    return out.filter(Boolean).sort((a, b) => a.title.localeCompare(b.title))
  }, [graph, selected, byId])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !graph) return []
    return graph.nodes
      .filter(n => n.title.toLowerCase().includes(q) || n.aliases.some(a => a.toLowerCase().includes(q)) || n.tags.some(t => t.toLowerCase().includes(q)))
      .sort((a, b) => Number(a.ghost) - Number(b.ghost) || b.degree - a.degree)
      .slice(0, 8)
  }, [query, graph])

  const select = useCallback((n: VaultNode) => {
    setHidden(prev => {
      if (!n.ghost && prev.has(n.folder)) {
        const next = new Set(prev)
        next.delete(n.folder)
        return next
      }
      return prev
    })
    if (n.ghost) setShowGhosts(true)
    setSelected(n)
    setTimeout(() => graphRef.current?.focus(n.id), 60)
  }, [])

  const toggleFolder = (f: string) =>
    setHidden(prev => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  if (loading && !graph) {
    return (
      <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-muted)' }}>
        <Loader2 size={14} className="animate-spin" /> Reading the vault…
      </div>
    )
  }

  if (error && !graph) {
    return error.needsToken ? (
      <EmptyState title="Connect the vault" body={error.message} action="Add GitHub token" onAction={onOpenSettings} />
    ) : (
      <EmptyState title="Couldn’t load the vault" body={error.message} action="Try again" onAction={load} />
    )
  }

  if (!graph) return null
  const noteCount = graph.nodes.filter(n => !n.ghost).length
  const ghostCount = graph.nodes.length - noteCount

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-[360px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--iven-muted)' }} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && matches[0]) {
                select(matches[0])
                setQuery('')
              }
              if (e.key === 'Escape') setQuery('')
            }}
            placeholder="Find a note, alias or tag"
            aria-label="Find a note"
            className="w-full text-[13px] pl-9 pr-3 py-2 rounded-lg outline-none"
            style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
          />
          {matches.length > 0 && (
            <ul
              className="absolute z-30 left-0 right-0 mt-1 rounded-lg overflow-hidden list-none p-1 m-0"
              style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)', boxShadow: '0 12px 30px rgba(0,0,0,0.18)' }}
            >
              {matches.map(m => (
                <li key={m.id}>
                  <button
                    onClick={() => {
                      select(m)
                      setQuery('')
                    }}
                    className="w-full flex items-center justify-between gap-3 text-left text-[13px] px-3 py-2 rounded-md hover:opacity-80"
                    style={{ color: m.ghost ? 'var(--iven-muted)' : 'var(--iven-text)' }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span style={{ width: 8, height: 8, borderRadius: 99, flexShrink: 0, background: m.ghost ? 'transparent' : colorFor(m), border: m.ghost ? '1px dashed var(--iven-muted)' : 'none' }} />
                      <span className="truncate">{m.title}</span>
                    </span>
                    <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--iven-muted)' }}>
                      {m.ghost ? 'unwritten' : m.folder === 'root' ? 'vault' : m.folder}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {folders.map(([f, count]) => {
            const on = !hidden.has(f)
            const swatch = colorFor({ folder: f } as VaultNode)
            return (
              <Chip key={f} on={on} onClick={() => toggleFolder(f)} label={`${f === 'root' ? 'Vault root' : f} · ${count}`} swatch={swatch} />
            )
          })}
          {ghostCount > 0 && <Chip on={showGhosts} onClick={() => setShowGhosts(v => !v)} label={`Unwritten · ${ghostCount}`} dashed />}
        </div>

        <div className="flex items-center gap-1 ml-auto">
          <IconButton label="Fit to screen" onClick={() => graphRef.current?.fit()}><Maximize2 size={14} /></IconButton>
          <IconButton label="Reset layout" onClick={() => graphRef.current?.resetLayout()}><RotateCcw size={14} /></IconButton>
          <IconButton label="Reload from GitHub" onClick={load}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          </IconButton>
        </div>
      </div>

      <div
        className="relative rounded-2xl overflow-hidden"
        style={{
          height: 'min(72vh, 760px)',
          minHeight: 420,
          background: 'var(--iven-surface)',
          border: '1px solid var(--iven-border)',
          backgroundImage: 'radial-gradient(color-mix(in srgb, var(--iven-grid) 55%, transparent) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        <VaultGraph
          handleRef={graphRef}
          nodes={visible.nodes}
          edges={visible.edges}
          selectedId={selected?.id ?? null}
          colorFor={colorFor}
          onSelect={select}
        />
        {selected && (
          <NotePreview
            node={selected}
            backlinks={backlinks}
            onClose={() => setSelected(null)}
            onSelectNode={select}
            onOpenLink={target => {
              const n = resolveLink(target)
              if (n) select(n)
            }}
          />
        )}
        <div className="absolute left-3 bottom-3 font-mono text-[10px] px-2 py-1 rounded-md pointer-events-none" style={{ background: 'color-mix(in srgb, var(--iven-bg) 80%, transparent)', color: 'var(--iven-muted)' }}>
          {noteCount} notes · {graph.edges.length} links · synced {formatAgo(graph.updatedAt, Date.now())}
          {graph.commitSha ? ` · ${graph.commitSha.slice(0, 7)}` : ''}
        </div>
      </div>
      {error && (
        <div className="text-[12px]" style={{ color: 'var(--iven-warn)' }}>
          Reload failed: {error.message}
        </div>
      )}
    </div>
  )
}

function Chip({ on, onClick, label, swatch, dashed }: { on: boolean; onClick: () => void; label: string; swatch?: string; dashed?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.5px] px-2.5 py-1.5 rounded-full transition-opacity"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)', opacity: on ? 1 : 0.45 }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 99, background: dashed ? 'transparent' : swatch, border: dashed ? '1px dashed var(--iven-muted)' : 'none' }} />
      {label}
    </button>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="p-2 rounded-lg"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', color: 'var(--iven-muted)' }}
    >
      {children}
    </button>
  )
}
