'use client'

import { useState, useMemo, memo } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { Calendar, Flag, ExternalLink, Radar, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { moveApplicationStage, stageChangePatch } from '@/lib/internship/supabase'
import type { Application, Contact, Stage } from '@/types/internship'
import { STAGES, STAGE_LABELS } from '@/types/internship'
import { daysUntil, formatShortDate } from '@/lib/internship/dates'
import { daysSinceScraped, scrapedAgoLabel, hoursSincePosted, postedAgoLabel, type PostedSort } from '@/lib/internship/expiry'
import { duplicateBadge, type DuplicateInfo } from '@/lib/internship/duplicates'
import { flagLabel, isLikelyIneligible } from '@/lib/internship/posting-text'
import { Pill, LaneBadge, CityBadge, PriorityDot, ReferralPill, DupePill } from './ui'

function Card({
  app,
  expiryDays,
  onOpen,
  dragging,
  dupeLabel,
  dupeTone,
  dupeTitle,
  warmNames,
}: {
  app: Application
  expiryDays: number
  onOpen: () => void
  dragging?: boolean
  warmNames?: string
  dupeLabel?: string
  dupeTone?: string
  dupeTitle?: string
}) {
  const dl = app.deadline ? daysUntil(app.deadline) : null
  const scraped = daysSinceScraped(app)
  const expiringSoon = scraped !== null && app.stage === 'wishlist' && !app.expiry_kept && scraped >= expiryDays - 2
  return (
    <div
      onClick={onOpen}
      className="rounded-xl p-3 cursor-pointer transition-shadow select-none"
      style={{
        background: 'var(--iven-surface)',
        border: '1px solid var(--iven-grid)',
        boxShadow: dragging ? '0 12px 28px rgba(20,16,12,0.3)' : 'none',
        opacity: dragging ? 0.95 : 1,
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <LaneBadge lane={app.lane} />
          <CityBadge city={app.city_tag} />
          <ReferralPill status={app.referral_status} />
          <DupePill label={dupeLabel} tone={dupeTone} title={dupeTitle} />
          {warmNames && (
            <Pill color="#7C8C5A" title={`You know ${warmNames} here`}>
              <UserRound size={9} className="inline mr-1" /> Warm
            </Pill>
          )}
          {app.stage === 'wishlist' && isLikelyIneligible(app.eligibility_flags) && (
            <Pill color="#A8743B" title={`The posting says: ${app.eligibility_flags.map(flagLabel).join(', ')}`}>
              Check year
            </Pill>
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {!app.is_paid_confirmed && <Flag size={12} style={{ color: '#A8743B' }} />}
          <PriorityDot priority={app.priority} />
        </div>
      </div>
      <div className="text-[14px] font-semibold leading-tight" style={{ color: 'var(--iven-text)' }}>
        {app.company}
      </div>
      <div className="text-[12px] leading-tight mt-0.5" style={{ color: 'var(--iven-muted)' }}>
        {app.role_title}
      </div>
      {dl !== null && (
        <div
          className="flex items-center gap-1 mt-2 tabular-nums text-[11px] font-semibold"
          style={{ color: dl <= 7 ? '#A8743B' : 'var(--iven-muted)' }}
        >
          <Calendar size={10} />
          {dl < 0 ? `${Math.abs(dl)}d overdue` : `${dl}d left`}
        </div>
      )}
      {scraped !== null && (
        <div
          className="flex items-center gap-1 mt-1.5 tabular-nums text-[11px] font-semibold"
          style={{ color: expiringSoon ? '#A8743B' : 'var(--iven-muted)' }}
          title={`${app.posted_at ? `Posted ${formatShortDate(app.posted_at)} · ` : ''}Found by the scan on ${formatShortDate(app.scraped_at!)}${
            app.stage === 'wishlist' && !app.expiry_kept ? ` · expires after ${expiryDays} days unapplied` : ''
          }`}
        >
          <Radar size={10} />
          {app.posted_at ? postedAgoLabel(hoursSincePosted(app)) : scrapedAgoLabel(scraped)}
        </div>
      )}
    </div>
  )
}

const MemoCard = memo(Card)

// Every mounted card registers with dnd-kit, so a column only mounts a slice
// and grows on demand; thousands of scanned cards froze search and clicks.
const COLUMN_PAGE = 50
const TABLE_PAGE = 200

function ShowMore({ hidden, step, onClick }: { hidden: number; step: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-3 py-2 w-full"
      style={{ border: '1px dashed var(--iven-border)', color: 'var(--iven-muted)' }}
    >
      Show {Math.min(step, hidden)} more · {hidden} hidden
    </button>
  )
}

const DraggableCard = memo(function DraggableCard({
  app,
  expiryDays,
  onOpen,
  dupeLabel,
  dupeTone,
  dupeTitle,
  warmNames,
}: {
  app: Application
  expiryDays: number
  onOpen: (a: Application) => void
  warmNames?: string
  dupeLabel?: string
  dupeTone?: string
  dupeTitle?: string
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: app.id })
  const open = useMemo(() => () => onOpen(app), [onOpen, app])
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} style={{ opacity: isDragging ? 0.4 : 1 }}>
      <MemoCard app={app} expiryDays={expiryDays} onOpen={open} dupeLabel={dupeLabel} dupeTone={dupeTone} dupeTitle={dupeTitle} warmNames={warmNames} />
    </div>
  )
})

function Column({
  stage,
  apps,
  expiryDays,
  onOpen,
  duplicates,
  warm,
}: {
  stage: Stage
  apps: Application[]
  expiryDays: number
  onOpen: (a: Application) => void
  duplicates: Map<string, DuplicateInfo>
  warm: Map<string, Contact[]>
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  const [limit, setLimit] = useState(COLUMN_PAGE)
  const shown = apps.length > limit ? apps.slice(0, limit) : apps
  return (
    <div className="flex flex-col flex-shrink-0" style={{ width: 268 }}>
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase" style={{ color: 'var(--iven-text)' }}>
          {STAGE_LABELS[stage]}
        </span>
        <span className="tabular-nums text-[11px] font-semibold" style={{ color: 'var(--iven-muted)' }}>
          {apps.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className="flex flex-col gap-2 rounded-xl p-2 flex-1 transition-colors"
        style={{
          background: isOver ? 'color-mix(in srgb, var(--iven-accent) 12%, var(--iven-bg))' : 'var(--iven-bg)',
          border: '1px solid var(--iven-grid)',
          minHeight: 120,
        }}
      >
        {shown.map(a => {
          const badge = duplicateBadge(a, duplicates.get(a.id))
          return (
            <DraggableCard
              key={a.id}
              app={a}
              expiryDays={expiryDays}
              onOpen={onOpen}
              dupeLabel={badge?.label}
              dupeTone={badge?.tone}
              dupeTitle={badge?.title}
              warmNames={warm.get(a.id)?.map(c => c.name).join(', ')}
            />
          )
        })}
        {apps.length > limit && (
          <ShowMore hidden={apps.length - limit} step={COLUMN_PAGE} onClick={() => setLimit(l => l + COLUMN_PAGE)} />
        )}
      </div>
    </div>
  )
}

export default memo(Board)

function Board({
  applications,
  expiryDays,
  onChange,
  onOpen,
  view,
  postedSort,
  duplicates,
  warm,
}: {
  applications: Application[]
  warm: Map<string, Contact[]>
  expiryDays: number
  onChange: (apps: Application[]) => void
  onOpen: (a: Application) => void
  view: 'board' | 'table'
  postedSort: PostedSort | 'all' | 'duplicates'
  duplicates: Map<string, DuplicateInfo>
}) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const byStage = useMemo(() => {
    const map: Record<Stage, Application[]> = {
      wishlist: [], applied: [], oa: [], interview: [], offer: [], closed: [],
    }
    for (const a of applications) map[a.stage].push(a)
    return map
  }, [applications])

  const activeApp = applications.find(a => a.id === activeId) ?? null
  const activeBadge = activeApp ? duplicateBadge(activeApp, duplicates.get(activeApp.id)) : undefined

  function handleStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
  }

  async function handleEnd(e: DragEndEvent) {
    setActiveId(null)
    if (!e.over) return
    const toStage = e.over.id as Stage
    const app = applications.find(a => a.id === e.active.id)
    if (!app || app.stage === toStage) return

    // Optimistic update.
    const optimistic = applications.map(a =>
      a.id === app.id ? { ...a, ...stageChangePatch(a, toStage) } : a
    )
    onChange(optimistic)

    try {
      const supabase = createClient()
      await moveApplicationStage(supabase, app, toStage)
    } catch {
      onChange(applications) // revert
    }
  }

  if (view === 'table') {
    // Remount on sort change so a posted sort takes over from any clicked column.
    return (
      <TableView
        key={postedSort}
        applications={applications}
        onOpen={onOpen}
        initialSortKey={postedSort === 'all' ? 'updated_at' : null}
        duplicates={duplicates}
      />
    )
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleStart} onDragEnd={handleEnd}>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {STAGES.map(stage => (
          <Column key={stage} stage={stage} apps={byStage[stage]} expiryDays={expiryDays} onOpen={onOpen} duplicates={duplicates} warm={warm} />
        ))}
      </div>
      <DragOverlay>
        {activeApp && (
          <Card
            app={activeApp}
            expiryDays={expiryDays}
            onOpen={() => {}}
            dragging
            dupeLabel={activeBadge?.label}
            dupeTone={activeBadge?.tone}
            dupeTitle={activeBadge?.title}
            warmNames={warm.get(activeApp.id)?.map(c => c.name).join(', ')}
          />
        )}
      </DragOverlay>
    </DndContext>
  )
}

function TableView({
  applications,
  onOpen,
  initialSortKey,
  duplicates,
}: {
  applications: Application[]
  onOpen: (a: Application) => void
  initialSortKey: keyof Application | null
  duplicates: Map<string, DuplicateInfo>
}) {
  const [sortKey, setSortKey] = useState<keyof Application | null>(initialSortKey)
  const [asc, setAsc] = useState(false)
  const [limit, setLimit] = useState(TABLE_PAGE)

  const sorted = useMemo(() => {
    if (!sortKey) return applications
    const copy = [...applications]
    copy.sort((a, b) => {
      const av = a[sortKey] ?? ''
      const bv = b[sortKey] ?? ''
      if (av < bv) return asc ? -1 : 1
      if (av > bv) return asc ? 1 : -1
      return 0
    })
    return copy
  }, [applications, sortKey, asc])

  function header(key: keyof Application, label: string) {
    return (
      <th
        onClick={() => {
          if (sortKey === key) setAsc(a => !a)
          else { setSortKey(key); setAsc(true) }
        }}
        className="text-left tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase px-3 py-2 cursor-pointer whitespace-nowrap"
        style={{ color: 'var(--iven-muted)' }}
      >
        {label}{sortKey === key ? (asc ? ' ↑' : ' ↓') : ''}
      </th>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl" style={{ border: '1px solid var(--iven-grid)' }}>
      <table className="w-full border-collapse">
        <thead>
          <tr style={{ borderBottom: '1px solid var(--iven-grid)', background: 'var(--iven-surface)' }}>
            {header('company', 'Company')}
            {header('role_title', 'Role')}
            {header('stage', 'Stage')}
            {header('lane', 'Lane')}
            {header('priority', 'Priority')}
            {header('applied_at', 'Applied')}
            {header('deadline', 'Deadline')}
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, limit).map(a => {
            const badge = duplicateBadge(a, duplicates.get(a.id))
            return (
              <tr
                key={a.id}
                onClick={() => onOpen(a)}
                className="cursor-pointer transition-colors"
                style={{ borderBottom: '1px solid var(--iven-grid)' }}
              >
                <td className="px-3 py-2.5 text-[13px] font-medium" style={{ color: 'var(--iven-text)' }}>
                  <span className="flex items-center gap-1.5">
                    {!a.is_paid_confirmed && <Flag size={11} style={{ color: '#A8743B' }} />}
                    {a.company}
                    <DupePill label={badge?.label} tone={badge?.tone} title={badge?.title} />
                  </span>
                </td>
                <td className="px-3 py-2.5 text-[13px]" style={{ color: 'var(--iven-muted)' }}>{a.role_title}</td>
                <td className="px-3 py-2.5"><span className="text-[12px]" style={{ color: 'var(--iven-text)' }}>{STAGE_LABELS[a.stage]}</span></td>
                <td className="px-3 py-2.5"><LaneBadge lane={a.lane} /></td>
                <td className="px-3 py-2.5"><PriorityDot priority={a.priority} /></td>
                <td className="px-3 py-2.5 text-[12px] tabular-nums whitespace-nowrap" style={{ color: 'var(--iven-muted)' }}>
                  {a.applied_at ? formatShortDate(a.applied_at) : '—'}
                </td>
                <td className="px-3 py-2.5 text-[12px] tabular-nums" style={{ color: 'var(--iven-muted)' }}>
                  {a.deadline ? `${daysUntil(a.deadline)}d` : '—'}
                </td>
                <td className="px-3 py-2.5">
                  {a.job_url ? (
                    <a
                      href={a.job_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-md px-2.5 py-1.5 whitespace-nowrap transition-colors"
                      style={{ background: 'var(--iven-accent)', color: '#2C1F0E' }}
                      title="Open the application link"
                    >
                      <ExternalLink size={11} /> Apply
                    </a>
                  ) : (
                    <span className="text-[12px]" style={{ color: 'var(--iven-muted)' }}>—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {sorted.length > limit && (
        <div className="p-2">
          <ShowMore hidden={sorted.length - limit} step={TABLE_PAGE} onClick={() => setLimit(l => l + TABLE_PAGE)} />
        </div>
      )}
    </div>
  )
}
