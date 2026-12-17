'use client'

import { useEffect, useMemo, useState } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ExternalLink, Loader2, X } from 'lucide-react'
import type { VaultNode, VaultNoteResponse } from '@/types/compute-node'

const WIKILINK = /!?\[\[([^\]\n]+?)\]\]/g

// Turn [[Target|label]] into links the renderer can hand back to the graph,
// leaving fenced code untouched.
function linkify(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((chunk, i) =>
      i % 2 === 1
        ? chunk
        : chunk.replace(WIKILINK, (_, inner: string) => {
            const [targetPart, label] = inner.split('|')
            const target = targetPart.split('#')[0].trim()
            const text = (label ?? targetPart).trim().replace(/[[\]]/g, '')
            return `[${text}](wikilink:${encodeURIComponent(target)})`
          })
    )
    .join('')
}

export default function NotePreview({
  node,
  backlinks,
  onClose,
  onOpenLink,
  onSelectNode,
}: {
  node: VaultNode
  backlinks: VaultNode[]
  onClose: () => void
  onOpenLink: (target: string) => void
  onSelectNode: (node: VaultNode) => void
}) {
  const [note, setNote] = useState<VaultNoteResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setNote(null)
    setError(null)
    if (!node.path) return
    const ctrl = new AbortController()
    fetch(`/api/compute-node/vault/note?path=${encodeURIComponent(node.path)}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(async r => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error ?? `Error ${r.status}`)
        setNote(body as VaultNoteResponse)
      })
      .catch(e => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => ctrl.abort()
  }, [node.path])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const markdown = useMemo(() => (note ? linkify(note.markdown) : ''), [note])

  return (
    <aside
      className="absolute z-20 flex flex-col overflow-hidden inset-x-0 bottom-0 max-h-[72%] rounded-t-2xl md:inset-y-3 md:right-3 md:left-auto md:bottom-3 md:max-h-none md:w-[420px] md:rounded-2xl"
      style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)', boxShadow: '0 18px 50px rgba(0,0,0,0.25)' }}
      aria-label={`Preview of ${node.title}`}
    >
      <div className="flex items-start gap-3 px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
        <div className="min-w-0 flex-1">
          <div className="tabular-nums text-[11px] uppercase tracking-[0.06em] mb-1" style={{ color: 'var(--iven-accent)' }}>
            {node.ghost ? 'Not written yet' : node.folder === 'root' ? 'Vault' : node.folder}
          </div>
          <h2 className="text-[22px] font-bold leading-tight m-0" style={{ color: 'var(--iven-text)' }}>
            {node.title}
          </h2>
          {(note?.tags.length || note?.updated) && (
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {note?.tags.map(t => (
                <span key={t} className="tabular-nums text-[11px] px-2 py-0.5 rounded-full" style={{ background: 'var(--iven-surface)', color: 'var(--iven-muted)', border: '1px solid var(--iven-grid)' }}>
                  #{t}
                </span>
              ))}
              {note?.updated && (
                <span className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>
                  updated {note.updated}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {note?.htmlUrl && (
            <a href={note.htmlUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-md" style={{ color: 'var(--iven-muted)' }} aria-label="Open on GitHub" title="Open on GitHub">
              <ExternalLink size={15} />
            </a>
          )}
          <button onClick={onClose} className="p-1.5 rounded-md" style={{ color: 'var(--iven-muted)' }} aria-label="Close preview">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {node.ghost ? (
          <p className="text-[13px] m-0" style={{ color: 'var(--iven-muted)' }}>
            Other notes link to “{node.title}”, but the note doesn’t exist in the vault yet.
          </p>
        ) : error ? (
          <p className="text-[13px] m-0" style={{ color: 'var(--iven-warn)' }}>{error}</p>
        ) : !note ? (
          <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-muted)' }}>
            <Loader2 size={14} className="animate-spin" /> Loading note…
          </div>
        ) : (
          <div className="cn-md text-[13.5px] leading-relaxed" style={{ color: 'var(--iven-text)' }}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              urlTransform={url => (url.startsWith('wikilink:') ? url : defaultUrlTransform(url))}
              components={{
                a({ href, children }) {
                  if (href?.startsWith('wikilink:')) {
                    const target = decodeURIComponent(href.slice('wikilink:'.length))
                    return (
                      <button type="button" onClick={() => onOpenLink(target)} className="cn-wikilink">
                        {children}
                      </button>
                    )
                  }
                  return (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {children}
                    </a>
                  )
                },
              }}
            >
              {markdown}
            </ReactMarkdown>
          </div>
        )}

        {backlinks.length > 0 && (
          <div className="mt-6 pt-4" style={{ borderTop: '1px solid var(--iven-grid)' }}>
            <div className="tabular-nums text-[11px] uppercase tracking-[0.06em] mb-2" style={{ color: 'var(--iven-muted)' }}>
              Linked notes · {backlinks.length}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {backlinks.map(b => (
                <button
                  key={b.id}
                  onClick={() => onSelectNode(b)}
                  className="text-[12px] px-2.5 py-1 rounded-lg"
                  style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', color: b.ghost ? 'var(--iven-muted)' : 'var(--iven-text)' }}
                >
                  {b.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
