'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Gift, Undo2 } from 'lucide-react'
import type { WishlistCategory, WishlistItem } from '@/types/wishlist'

// The store's own product photo. Decorative: the name sits right beside it.
// Renders nothing when a gift has no photo or the store stops serving it.
function GiftPhoto({ src, dimmed }: { src: string | null; dimmed: boolean }) {
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLImageElement>(null)
  // A photo that failed before the page became interactive never fires onError.
  useEffect(() => {
    const img = ref.current
    if (img?.complete && img.naturalWidth === 0) setFailed(true)
  }, [src])
  if (!src || failed) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      width={88}
      height={88}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-[88px] w-[88px] shrink-0 rounded-md border border-pf-card-line bg-pf-band object-cover ${
        dimmed ? 'opacity-50 grayscale' : ''
      }`}
    />
  )
}

const TOKENS_KEY = 'wishlist-undo-tokens'

function readTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

function writeTokens(tokens: Record<string, string>) {
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens))
  } catch {
    // Storage blocked: the claim still saves, the buyer just can't undo it here.
  }
}

interface Props {
  categories: WishlistCategory[]
  items: WishlistItem[]
  initialClaimed: string[]
}

export default function WishlistBoard({ categories, items, initialClaimed }: Props) {
  const [claimed, setClaimed] = useState<Set<string>>(() => new Set(initialClaimed))
  const [mine, setMine] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => setMine(readTokens()), [])

  async function send(itemId: string, action: 'claim' | 'undo') {
    setPending(itemId)
    setNotice(null)
    try {
      const res = await fetch('/api/wishlist/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, action, token: mine[itemId] }),
      })
      const data = await res.json().catch(() => ({}))
      const next = new Set(claimed)
      const tokens = { ...mine }
      if (action === 'claim' && res.ok) {
        next.add(itemId)
        tokens[itemId] = data.token
      } else if (action === 'undo' && res.ok) {
        next.delete(itemId)
        delete tokens[itemId]
      } else if (res.status === 409) {
        next.add(itemId)
        setNotice('Someone already got that one. Pick another?')
      } else {
        setNotice(data.error ?? 'Something went wrong. Try again.')
      }
      setClaimed(next)
      setMine(tokens)
      writeTokens(tokens)
    } catch {
      setNotice('No connection. Try again.')
    } finally {
      setPending(null)
    }
  }

  function confirmClaim(item: WishlistItem) {
    if (window.confirm(`Mark "${item.name}" as bought? Stephen won't see who got it.`)) {
      send(item.id, 'claim')
    }
  }

  return (
    <>
      <nav
        aria-label="Gift categories"
        className="sticky top-0 z-40 -mx-5 px-5 py-3 bg-pf-bg border-b border-pf-line flex gap-2 overflow-x-auto"
      >
        {categories.map(c => (
          <a
            key={c.id}
            href={`#${c.id}`}
            className="shrink-0 inline-flex items-center h-10 px-4 rounded-full border border-pf-card-line bg-pf-card font-mono text-[12px] uppercase tracking-[0.14em] text-pf-text active:bg-pf-band"
          >
            {c.label}
          </a>
        ))}
      </nav>

      <div role="status" aria-live="polite" className="min-h-0">
        {notice && (
          <p className="mt-4 rounded-md border border-pf-card-line bg-pf-card px-4 py-3 text-[15px] text-pf-text">
            {notice}
          </p>
        )}
      </div>

      {categories.map(category => {
        const list = items.filter(i => i.category === category.id)
        return (
          <section key={category.id} id={category.id} className="scroll-mt-20 pt-10">
            <h2 className="font-display uppercase leading-none text-pf-text text-[2.4rem]">{category.label}</h2>
            <p className="mt-1 text-[15px] text-pf-muted">{category.blurb}</p>

            {list.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-pf-card-line px-4 py-5 text-[15px] text-pf-muted">
                Specific picks coming soon. Anything in this category is welcome.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {list.map(item => {
                  const isClaimed = claimed.has(item.id)
                  const isMine = Boolean(mine[item.id])
                  const busy = pending === item.id
                  return (
                    <li
                      key={item.id}
                      className={`rounded-lg border p-4 transition-colors ${
                        isClaimed ? 'border-pf-line bg-pf-band' : 'border-pf-card-line bg-pf-card'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <GiftPhoto src={item.image_url} dimmed={isClaimed} />
                        <div className="min-w-0 flex-1">
                          {item.brand && (
                            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-pf-faint">{item.brand}</p>
                          )}
                          <h3
                            className={`mt-0.5 text-[18px] font-semibold leading-snug ${
                              isClaimed ? 'text-pf-muted line-through' : 'text-pf-text'
                            }`}
                          >
                            {item.name}
                          </h3>
                          {item.detail && <p className="mt-1 text-[14.5px] leading-snug text-pf-muted">{item.detail}</p>}
                        </div>
                        {item.price && <span className="shrink-0 font-mono text-[15px] text-pf-text">{item.price}</span>}
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 h-12 rounded-md border border-pf-text text-pf-text text-[15px] font-medium active:bg-pf-text active:text-pf-bg"
                          >
                            View <ArrowUpRight size={16} aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center justify-center h-12 rounded-md border border-dashed border-pf-card-line text-pf-muted text-[14px]">
                            Any store
                          </span>
                        )}

                        {!isClaimed && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => confirmClaim(item)}
                            className="inline-flex items-center justify-center gap-1.5 h-12 rounded-md bg-pf-accent text-pf-on-accent text-[15px] font-medium disabled:opacity-60"
                          >
                            <Gift size={16} aria-hidden="true" /> {busy ? 'Saving…' : 'I bought this'}
                          </button>
                        )}

                        {isClaimed && isMine && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => send(item.id, 'undo')}
                            className="inline-flex items-center justify-center gap-1.5 h-12 rounded-md border border-pf-line text-pf-muted text-[15px] disabled:opacity-60"
                          >
                            <Undo2 size={16} aria-hidden="true" /> {busy ? 'Undoing…' : 'Undo'}
                          </button>
                        )}

                        {isClaimed && !isMine && (
                          <span className="inline-flex items-center justify-center gap-1.5 h-12 rounded-md bg-pf-band border border-pf-line text-pf-muted text-[15px]">
                            <Check size={16} aria-hidden="true" /> Taken
                          </span>
                        )}
                      </div>
                      {isClaimed && isMine && (
                        <p className="mt-2 text-[13px] text-pf-faint">You marked this as bought.</p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </>
  )
}
