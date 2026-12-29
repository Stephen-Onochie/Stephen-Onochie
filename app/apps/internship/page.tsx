'use client'

import { useState, useEffect, useCallback, useMemo, useRef, useDeferredValue, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import IvenModule from '@/components/iven/IvenModule'
import { createClient } from '@/lib/supabase/client'
import {
  fetchApplications,
  fetchContacts,
  fetchInterviews,
  fetchTasks,
  fetchWeeklyGoals,
  fetchSettings,
  fetchFocusAreas,
  fetchTargets,
  fetchResponses,
  APPLIED_OR_LATER,
  moveApplicationStage,
  stageChangePatch,
} from '@/lib/internship/supabase'
import type {
  Application,
  Contact,
  Interview,
  Task,
  WeeklyGoal,
  InternshipSettings,
  FocusArea,
  Target,
  Stage,
  EmailResponse,
} from '@/types/internship'
import Board from '@/components/internship/Board'
import FilterBar, { EMPTY_FILTERS, type Filters } from '@/components/internship/FilterBar'
import QuickAddDialog from '@/components/internship/QuickAddDialog'
import ApplicationDetail from '@/components/internship/ApplicationDetail'
import ContactsPipeline from '@/components/internship/ContactsPipeline'
import ContactDialog from '@/components/internship/ContactDialog'
import InterviewsView from '@/components/internship/InterviewsView'
import Dashboard from '@/components/internship/Dashboard'
import ReminderBanners from '@/components/internship/ReminderBanners'
import SettingsPanel from '@/components/internship/SettingsPanel'
import SourcesView from '@/components/internship/SourcesView'
import ExpiredView from '@/components/internship/ExpiredView'
import AutomationView from '@/components/internship/AutomationView'
import AboutMeView from '@/components/internship/AboutMeView'
import ProjectIdeasView from '@/components/internship/ProjectIdeas'
import ResponsesView from '@/components/internship/ResponsesView'
import TodayPanel from '@/components/internship/TodayPanel'
import { Button } from '@/components/internship/ui'
import ApplyTracker from '@/components/internship/ApplyTracker'
import ApplyCelebration, { type CelebrationEvent } from '@/components/internship/ApplyCelebration'
import { applyPace } from '@/lib/internship/reminders'
import { isExpired, sortByPosted, DEFAULT_EXPIRY_DAYS } from '@/lib/internship/expiry'
import { buildTodayQueue, warmContacts } from '@/lib/internship/queue'
import { isHiddenNonUS } from '@/lib/internship/location'
import type { PostingCheck } from '@/lib/internship/posting'
import { findDuplicates, sortByDuplicateGroup } from '@/lib/internship/duplicates'

type Tab = 'board' | 'about' | 'projects' | 'responses' | 'expired' | 'contacts' | 'interviews' | 'sources' | 'automation' | 'dashboard' | 'settings'
const TABS: { key: Tab; label: string }[] = [
  { key: 'board', label: 'Board' },
  { key: 'about', label: 'About Me' },
  { key: 'projects', label: 'Projects' },
  { key: 'responses', label: 'Responses' },
  { key: 'expired', label: 'Expired' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'interviews', label: 'Interviews' },
  { key: 'sources', label: 'Sources' },
  { key: 'automation', label: 'Automation' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'settings', label: 'Settings' },
]

function InternshipTracker() {
  const searchParams = useSearchParams()

  const [tab, setTab] = useState<Tab>(() => {
    const param = searchParams.get('tab')
    return TABS.some(t => t.key === param) ? (param as Tab) : 'board'
  })
  const [loading, setLoading] = useState(true)

  const [applications, setApplications] = useState<Application[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [interviews, setInterviews] = useState<Interview[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoal[]>([])
  const [settings, setSettings] = useState<InternshipSettings | null>(null)
  const [focusAreas, setFocusAreas] = useState<FocusArea[]>([])
  const [targets, setTargets] = useState<Target[]>([])
  const [responses, setResponses] = useState<EmailResponse[]>([])

  // Board UI state
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'board' | 'table'>('board')

  // Dialog state
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddUrl, setQuickAddUrl] = useState<string | undefined>()
  const [detailApp, setDetailApp] = useState<Application | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [contactDialog, setContactDialog] = useState<Contact | null>(null)
  const [contactDialogOpen, setContactDialogOpen] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) return
    const [apps, cts, ivs, tks, goals, st, areas, tgts, rsp] = await Promise.all([
      fetchApplications(supabase),
      fetchContacts(supabase),
      fetchInterviews(supabase),
      fetchTasks(supabase),
      fetchWeeklyGoals(supabase),
      fetchSettings(supabase),
      fetchFocusAreas(supabase),
      fetchTargets(supabase),
      fetchResponses(supabase),
    ])
    setApplications(apps)
    setContacts(cts)
    setInterviews(ivs)
    setTasks(tks)
    setWeeklyGoals(goals)
    setSettings(st)
    setFocusAreas(areas)
    setTargets(tgts)
    setResponses(rsp)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Bookmarklet entry: /apps/internship?add=<url> opens quick-add prefilled.
  useEffect(() => {
    const addUrl = searchParams.get('add')
    if (addUrl) {
      setQuickAddUrl(addUrl)
      setQuickAddOpen(true)
    }
  }, [searchParams])

  const pace = useMemo(() => applyPace(applications, weeklyGoals), [applications, weeklyGoals])
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null)
  const [bumpKey, setBumpKey] = useState(0)
  const clearCelebration = useCallback(() => setCelebration(null), [])

  // Celebrate every card that newly becomes an application, however it got
  // there: dragged on the board, stage changed in the detail panel, Applied On
  // filled in, or quick-added straight into Applied.
  const snapshotRef = useRef<Map<string, { stage: Stage; applied: boolean }> | null>(null)
  useEffect(() => {
    if (loading) return
    const prev = snapshotRef.current
    snapshotRef.current = new Map(applications.map(a => [a.id, { stage: a.stage, applied: !!a.applied_at }]))
    if (!prev) return
    const fresh = applications.find(a => {
      if (!APPLIED_OR_LATER.includes(a.stage)) return false
      const before = prev.get(a.id)
      if (!before) return true
      return before.stage === 'wishlist' || (!before.applied && !!a.applied_at)
    })
    if (!fresh) return
    setBumpKey(k => k + 1)
    setCelebration({ key: Date.now(), company: fresh.company, role: fresh.role_title, pace })
  }, [applications, loading, pace])

  const expiryDays = settings?.expiry_days ?? DEFAULT_EXPIRY_DAYS
  const usOnly = settings?.us_only ?? true
  const [active, expired] = useMemo(() => {
    const now = new Date()
    const live: Application[] = []
    const gone: Application[] = []
    for (const a of applications) {
      if (isHiddenNonUS(a, usOnly)) continue
      if (!isExpired(a, expiryDays, now)) live.push(a)
      else if (!a.expiry_cleared_at) gone.push(a)
    }
    return [live, gone]
  }, [applications, expiryDays, usOnly])

  // Computed over every live card, not the filtered list, so a badge doesn't
  // change when a filter hides its twin.
  const duplicates = useMemo(() => findDuplicates(active), [active])

  const warm = useMemo(() => warmContacts(active, contacts), [active, contacts])
  const salesAreas = useMemo(() => focusAreas.filter(f => /sales/i.test(f.name)), [focusAreas])
  const today = useMemo(() => {
    const byId = new Map(active.map(a => [a.id, a]))
    const skipIds = new Set<string>()
    duplicates.forEach((info, id) => {
      if (info.relatedIds.slice(0, info.sameCount).some(other => byId.get(other)?.applied_at)) skipIds.add(id)
    })
    return buildTodayQueue({
      apps: active,
      contacts,
      salesAreaIds: new Set(salesAreas.map(f => f.id)),
      mix: { engineering: settings?.daily_engineering ?? 3, sales: settings?.daily_sales ?? 2 },
      skipIds,
    })
  }, [active, contacts, duplicates, salesAreas, settings])

  const applyChecks = useCallback((checks: PostingCheck[]) => {
    const byId = new Map(checks.map(c => [c.id, c]))
    setApplications(prev =>
      prev.map(a => {
        const c = byId.get(a.id)
        return c ? { ...a, eligibility_flags: c.eligibility_flags, eligibility_checked_at: c.eligibility_checked_at } : a
      })
    )
  }, [])

  const reviewCount = useMemo(() => responses.filter(r => r.status === 'review').length, [responses])
  const reloadResponses = useCallback(async () => {
    const supabase = createClient()
    const [apps, rsp] = await Promise.all([fetchApplications(supabase), fetchResponses(supabase)])
    setApplications(apps)
    setResponses(rsp)
  }, [])

  const deferredSearch = useDeferredValue(search)
  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase()
    const matches = active.filter(a => {
      if (filters.lane !== 'all' && a.lane !== filters.lane) return false
      if (filters.city !== 'all' && a.city_tag !== filters.city) return false
      if (filters.roleType !== 'all' && a.role_type !== filters.roleType) return false
      if (filters.priority !== 'all' && a.priority !== filters.priority) return false
      if (filters.referral !== 'all' && a.referral_status !== filters.referral) return false
      if (filters.area !== 'all' && a.focus_area_id !== filters.area) return false
      if (filters.paidOnly && a.is_paid_confirmed) return false
      if (q && !a.company.toLowerCase().includes(q) && !a.role_title.toLowerCase().includes(q)) return false
      return true
    })
    return filters.dupesOnly ? sortByDuplicateGroup(matches, duplicates) : sortByPosted(matches, filters.sort)
  }, [active, filters, deferredSearch, duplicates])

  const openApp = useCallback((a: Application) => {
    setDetailApp(a)
    setDetailOpen(true)
  }, [])

  // Board hands back the full (filtered) set with one card moved; merge those
  // changes into the master list by id.
  const mergeBoardChange = useCallback((next: Application[]) => {
    const byId = new Map(next.map(n => [n.id, n]))
    setApplications(prev => prev.map(a => byId.get(a.id) ?? a))
  }, [])

  const detailRelated = useMemo(() => {
    const info = detailOpen && detailApp ? duplicates.get(detailApp.id) : undefined
    if (!info) return []
    const byId = new Map(applications.map(a => [a.id, a]))
    return info.relatedIds.flatMap((id, i) => {
      const app = byId.get(id)
      return app ? [{ app, samePosting: i < info.sameCount }] : []
    })
  }, [detailOpen, detailApp, duplicates, applications])

  const detailPeople = useMemo(() => {
    if (!detailApp) return []
    const atCompany = new Set(warmContacts([detailApp], contacts).get(detailApp.id)?.map(c => c.id))
    return contacts.filter(c => atCompany.has(c.id) || c.linked_application_id === detailApp.id)
  }, [detailApp, contacts])

  const saveContact = useCallback((c: Contact) => {
    setContacts(prev => (prev.some(x => x.id === c.id) ? prev.map(x => (x.id === c.id ? c : x)) : [c, ...prev]))
  }, [])

  const areaOptions = useMemo(() => Object.fromEntries(focusAreas.map(f => [f.id, f.name])), [focusAreas])

  function openContact(c: Contact) {
    setContactDialog(c)
    setContactDialogOpen(true)
  }

  const markApplied = useCallback((app: Application) => {
    setApplications(prev => prev.map(a => (a.id === app.id ? { ...a, ...stageChangePatch(a, 'applied') } : a)))
    moveApplicationStage(createClient(), app, 'applied').catch(() => {
      setApplications(prev => prev.map(a => (a.id === app.id ? app : a)))
    })
  }, [])

  const mergeApp = useCallback((id: string, patch: Partial<Application>) => {
    setApplications(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)))
    setDetailApp(prev => (prev?.id === id ? { ...prev, ...patch } : prev))
  }, [])

  function patchApp(updated: Application) {
    setApplications(prev => prev.map(a => (a.id === updated.id ? updated : a)))
    setDetailApp(updated)
  }

  return (
    <IvenModule
      title="Internship Tracker"
      right={
        <div className="flex items-center gap-3">
          {!loading && <ApplyTracker pace={pace} bumpKey={bumpKey} />}
          <Button
            onClick={() => {
              setQuickAddUrl(undefined)
              setQuickAddOpen(true)
            }}
          >
            <span className="flex items-center gap-1.5">
              <Plus size={13} /> Add Application
            </span>
          </Button>
        </div>
      }
    >
      {/* Internal tab bar */}
      <div className="iven-no-scrollbar flex gap-1 overflow-x-auto mb-5" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase whitespace-nowrap flex-shrink-0 px-4 py-2.5 transition-colors"
            style={{
              color: tab === t.key ? 'var(--iven-text)' : 'var(--iven-muted)',
              borderBottom: `2px solid ${tab === t.key ? 'var(--iven-accent)' : 'transparent'}`,
            }}
          >
            {t.label}
            {t.key === 'responses' && reviewCount > 0 && (
              <span className="ml-1.5" style={{ color: '#A8743B' }}>{reviewCount}</span>
            )}
            {t.key === 'expired' && expired.length > 0 && (
              <span className="ml-1.5" style={{ color: 'var(--iven-muted)' }}>{expired.length}</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="iven-indeterminate-track" />
      ) : (
        <>
          {tab === 'board' && (
            <>
              <ReminderBanners
                applications={active}
                contacts={contacts}
                interviews={interviews}
                tasks={tasks}
                weeklyGoals={weeklyGoals}
                expiryDays={expiryDays}
              />
              <TodayPanel
                queue={today}
                warm={warm}
                salesPaused={salesAreas.length > 0 && salesAreas.every(f => !f.active)}
                onOpen={openApp}
                onChecked={applyChecks}
                onApplied={markApplied}
              />
              <FilterBar
                filters={filters}
                onChange={setFilters}
                search={search}
                onSearch={setSearch}
                view={view}
                onView={setView}
                areaOptions={areaOptions}
                dupeCount={duplicates.size}
              />
              <Board
                applications={filtered}
                expiryDays={expiryDays}
                onChange={mergeBoardChange}
                onOpen={openApp}
                view={view}
                postedSort={filters.dupesOnly ? 'duplicates' : filters.sort}
                duplicates={duplicates}
                warm={warm}
              />
            </>
          )}

          {tab === 'about' && <AboutMeView />}

          {tab === 'projects' && <ProjectIdeasView applications={applications} />}

          {tab === 'responses' && (
            <ResponsesView
              responses={responses}
              applications={applications}
              onReload={reloadResponses}
              onOpenApp={openApp}
            />
          )}

          {tab === 'expired' && (
            <ExpiredView
              applications={expired}
              expiryDays={expiryDays}
              onChange={updated => setApplications(prev => prev.map(a => (a.id === updated.id ? updated : a)))}
              onCleared={ids => {
                const cleared = new Set(ids)
                setApplications(prev => prev.filter(a => !cleared.has(a.id)))
              }}
              onOpen={openApp}
            />
          )}

          {tab === 'contacts' && (
            <ContactsPipeline
              contacts={contacts}
              onChange={setContacts}
              onOpen={openContact}
              onAdd={() => {
                setContactDialog(null)
                setContactDialogOpen(true)
              }}
            />
          )}

          {tab === 'interviews' && (
            <InterviewsView interviews={interviews} applications={applications} onOpenApp={openApp} />
          )}

          {tab === 'sources' && (
            <SourcesView
              areas={focusAreas}
              targets={targets}
              applications={applications}
              onAreasChange={setFocusAreas}
              onTargetsChange={setTargets}
              onShowOnBoard={areaId => {
                setFilters({ ...EMPTY_FILTERS, area: areaId })
                setTab('board')
              }}
            />
          )}

          {tab === 'automation' && <AutomationView />}

          {tab === 'dashboard' && (
            <Dashboard
              applications={applications}
              contacts={contacts}
              interviews={interviews}
              tasks={tasks}
              weeklyGoals={weeklyGoals}
              focusAreas={focusAreas}
              onOpenApp={openApp}
              onOpenContact={openContact}
            />
          )}

          {tab === 'settings' && settings && (
            <SettingsPanel
              settings={settings}
              weeklyGoals={weeklyGoals}
              onSettingsChange={setSettings}
              onGoalsChange={setWeeklyGoals}
            />
          )}
        </>
      )}

      <ApplyCelebration event={celebration} onDone={clearCelebration} />

      {/* Dialogs */}
      <QuickAddDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        onCreated={app => setApplications(prev => [app, ...prev])}
        initialUrl={quickAddUrl}
      />
      <ApplicationDetail
        application={detailApp}
        focusAreas={focusAreas}
        expiryDays={expiryDays}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onChange={patchApp}
        onDeleted={id => setApplications(prev => prev.filter(a => a.id !== id))}
        related={detailRelated}
        onOpenRelated={openApp}
        people={detailPeople}
        onContactSaved={saveContact}
        onMerge={mergeApp}
      />
      <ContactDialog
        contact={contactDialog}
        open={contactDialogOpen}
        onOpenChange={setContactDialogOpen}
        applications={applications}
        onSaved={saveContact}
        onDeleted={id => setContacts(prev => prev.filter(c => c.id !== id))}
      />
    </IvenModule>
  )
}

export default function InternshipPage() {
  return (
    <Suspense fallback={<div className="p-8"><div className="iven-indeterminate-track" /></div>}>
      <InternshipTracker />
    </Suspense>
  )
}
