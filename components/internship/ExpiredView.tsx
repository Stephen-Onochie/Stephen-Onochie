'use client'

import { useState, useMemo } from 'react'
import { ExternalLink, RotateCcw, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { updateApplication, clearExpiredApplications } from '@/lib/internship/supabase'
import { formatShortDate } from '@/lib/internship/dates'
import { daysSinceScraped, MAX_POSTING_AGE_DAYS } from '@/lib/internship/expiry'
import type { Application } from '@/types/internship'
import { LaneBadge, CityBadge, Button } from './ui'

const LIST_PAGE = 200

export default function ExpiredView({
  applications,
  expiryDays,
  onChange,
  onCleared,
  onOpen,
}: {
  applications: Application[]
  expiryDays: number
  onChange: (app: Application) => void
  onCleared: (ids: string[]) => void
  onOpen: (a: Application) => void
}) {
  const sorted = useMemo(
    () => [...applications].sort((a, b) => (b.scraped_at ?? '').localeCompare(a.scraped_at ?? '')),
    [applications]
  )
  const [limit, setLimit] = useState(LIST_PAGE)

  const [clearing, setClearing] = useState(false)

  async function clearAll() {
    const n = sorted.length
    if (!confirm(`Clear all ${n} expired posting${n === 1 ? '' : 's'}? They're deleted for good, and the scan won't re-add them.`)) return
    setClearing(true)
    try {
      const ids = sorted.map(a => a.id)
      await clearExpiredApplications(createClient(), ids)
      onCleared(ids)
    } catch (e) {
      alert(`Couldn't clear expired postings: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setClearing(false)
    }
  }

  async function restore(app: Application) {
    await updateApplication(createClient(), app.id, { expiry_kept: true })
    onChange({ ...app, expiry_kept: true })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[13px] max-w-[620px]" style={{ color: 'var(--iven-muted)' }}>
          Postings the scan found that were posted over {MAX_POSTING_AGE_DAYS} days ago, or sat in Wishlist for {expiryDays}+
          days without an application. They&apos;re
          hidden from the board and reminders. Only the newest 50 are kept: older ones are deleted after each scan, which
          won&apos;t re-add them. Restore one to put it back on the board for good. Change the window in Settings.
        </p>
        {sorted.length > 0 && (
          <Button variant="danger" onClick={clearAll} disabled={clearing} title="Remove every expired posting from this list">
            <span className="inline-flex items-center gap-1.5">
              <Trash2 size={12} />
              {clearing ? 'Clearing…' : `Clear all (${sorted.length})`}
            </span>
          </Button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center text-[13px]"
          style={{ border: '1px dashed var(--iven-grid)', color: 'var(--iven-muted)' }}
        >
          Nothing expired.
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--iven-grid)' }}>
          {sorted.slice(0, limit).map(a => (
            <div
              key={a.id}
              onClick={() => onOpen(a)}
              className="flex items-center gap-3 px-4 py-3 cursor-pointer"
              style={{ borderBottom: '1px solid var(--iven-grid)', background: 'var(--iven-surface)' }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <LaneBadge lane={a.lane} />
                  <CityBadge city={a.city_tag} />
                </div>
                <div className="text-[14px] font-semibold truncate" style={{ color: 'var(--iven-text)' }}>
                  {a.company}
                </div>
                <div className="text-[12px] truncate" style={{ color: 'var(--iven-muted)' }}>
                  {a.role_title}
                </div>
              </div>
              <div className="tabular-nums text-[11px] font-semibold text-right whitespace-nowrap" style={{ color: 'var(--iven-muted)' }}>
                {a.posted_at && (
                  <>
                    Posted {formatShortDate(a.posted_at)}
                    <br />
                  </>
                )}
                Scraped {formatShortDate(a.scraped_at!)}
                <br />
                {daysSinceScraped(a)} days ago
              </div>
              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                {a.job_url && (
                  <a
                    href={a.job_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-md"
                    style={{ color: 'var(--iven-muted)' }}
                    title="Open the posting"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
                <button
                  onClick={() => restore(a)}
                  className="p-2 rounded-md"
                  style={{ color: 'var(--iven-muted)' }}
                  title="Restore to the board"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>
          ))}
          {sorted.length > limit && (
            <button
              onClick={() => setLimit(l => l + LIST_PAGE)}
              className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase px-4 py-3 w-full"
              style={{ background: 'var(--iven-surface)', color: 'var(--iven-muted)' }}
            >
              Show {Math.min(LIST_PAGE, sorted.length - limit)} more · {sorted.length - limit} hidden
            </button>
          )}
        </div>
      )}
    </div>
  )
}
