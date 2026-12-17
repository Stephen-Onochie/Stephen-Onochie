'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { AlignHorizontalDistributeCenter, Pencil, Plus, Redo2, Undo2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { WIDGETS, WIDGET_MAP } from './registry'
import DashboardCanvas from './DashboardCanvas'
import FlowEditor from './FlowEditor'
import WidgetBody from './WidgetBody'
import { useIvenDarkMode } from '../IvenDarkModeContext'
import { notify } from '@/lib/notices'
import { defaultConfig, flowOrder, loadLayout, minSize, saveLayout } from '@/lib/dashboard/layout'
import { CANVAS_W, firstFree, layoutWidth, tidy } from '@/lib/dashboard/geometry'
import type { DashboardLayoutConfig } from '@/types/health'

const BUTTON = 'td-focus flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-[15px] font-medium disabled:opacity-35'

interface Session {
  original: DashboardLayoutConfig
  past: DashboardLayoutConfig[]
  future: DashboardLayoutConfig[]
}

// Each widget has a pixel x/y/w/h, drawn centred. A window narrower than the
// drawing stacks the same widgets in one or two columns and leaves it untouched.
export default function DashboardHome() {
  const supabase = useMemo(() => createClient(), [])
  const { dark } = useIvenDarkMode()
  const [config, setConfig] = useState<DashboardLayoutConfig | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  const unsaved = useRef<DashboardLayoutConfig | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const editing = session !== null

  useEffect(() => {
    loadLayout(supabase).then(setConfig, () => {
      setLoadFailed(true)
      setConfig(defaultConfig())
      notify({ kind: 'error', message: 'Couldn’t load your layout. Showing the default one for now.' })
    })
  }, [supabase])

  useEffect(() => {
    if (!box) return
    const measure = () => setWidth(box.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [box])

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (unsaved.current) saveLayout(supabase, unsaved.current)
    unsaved.current = null
  }, [supabase])
  useEffect(() => flush, [flush])

  const show = useCallback((next: DashboardLayoutConfig) => {
    setConfig(next)
    unsaved.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 700)
  }, [flush])

  function change(next: DashboardLayoutConfig) {
    if (!config || !session) return
    setSession({ ...session, past: [...session.past.slice(-49), config], future: [] })
    show(next)
  }

  const undo = useCallback(() => {
    if (!config || !session?.past.length) return
    show(session.past[session.past.length - 1])
    setSession({ ...session, past: session.past.slice(0, -1), future: [config, ...session.future] })
  }, [config, session, show])

  const redo = useCallback(() => {
    if (!config || !session?.future.length) return
    show(session.future[0])
    setSession({ ...session, past: [...session.past, config], future: session.future.slice(1) })
  }, [config, session, show])

  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, undo, redo])

  function finish() {
    flush()
    setSession(null)
    setFocusId(null)
  }

  function cancel() {
    if (session?.past.length || session?.future.length) show(session.original)
    finish()
  }

  function add(id: string) {
    if (!config) return
    const spot = firstFree({ i: id, ...WIDGET_MAP[id].defaultLayout }, config.layout, CANVAS_W)
    change({
      widgets: [...config.widgets, id],
      layout: [...config.layout, spot],
      order: config.order && [...config.order, id],
    })
    setFocusId(id)
    setPickerOpen(false)
  }

  function remove(id: string) {
    if (!config) return
    change({
      widgets: config.widgets.filter(w => w !== id),
      layout: config.layout.filter(l => l.i !== id),
      order: config.order?.filter(w => w !== id),
    })
  }

  const drawn = config ? layoutWidth(config.layout) : 0
  const columns = width < 640 ? 1 : width >= drawn - 8 ? 0 : 2
  const available = WIDGETS.filter(w => !config?.widgets.includes(w.id))

  return (
    <div className="px-4 pb-6 pt-3 sm:px-7">
      {editing && (
        <div
          role="toolbar"
          aria-label="Edit layout"
          className="sticky top-3 z-40 mx-auto mb-7 flex w-full max-w-[860px] items-center gap-1 rounded-2xl p-1.5 sm:w-max"
          style={{
            background: 'var(--iven-raised)', color: 'var(--iven-text)', border: '1px solid var(--iven-hair)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.14)',
          }}
        >
          <button onClick={undo} disabled={!session.past.length} aria-label="Undo" title="Undo (⌘Z)" className={BUTTON}><Undo2 size={18} /></button>
          <button onClick={redo} disabled={!session.future.length} aria-label="Redo" title="Redo (⇧⌘Z)" className={BUTTON}><Redo2 size={18} /></button>
          {columns === 0 && config && (
            <>
              <button
                onClick={() => change({ ...config, layout: tidy(config.layout, minSize) })}
                title="Line everything up and close the gaps"
                className={BUTTON}
              >
                <AlignHorizontalDistributeCenter size={18} /> Tidy up
              </button>
              <Popover.Root open={pickerOpen} onOpenChange={setPickerOpen}>
                <Popover.Trigger className={BUTTON} disabled={!available.length}><Plus size={18} /> Add widget</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    data-iven-theme={dark ? 'dark' : 'light'}
                    sideOffset={10}
                    onCloseAutoFocus={e => e.preventDefault()}
                    className="z-50 grid max-h-[60vh] w-[240px] gap-0.5 overflow-y-auto rounded-2xl p-1.5"
                    style={{
                      background: 'var(--iven-raised)', color: 'var(--iven-text)', border: '1px solid var(--iven-hair)',
                      boxShadow: '0 18px 44px rgba(0,0,0,0.22)',
                    }}
                  >
                    {available.map(w => (
                      <button key={w.id} onClick={() => add(w.id)} className={`${BUTTON} w-full text-left hover:bg-[var(--iven-hair)]`}>
                        {w.label}
                      </button>
                    ))}
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            </>
          )}
          <span className="flex-1 sm:w-4" />
          <button onClick={cancel} className={BUTTON}>Cancel</button>
          <button onClick={finish} className={`${BUTTON} px-5 font-semibold`} style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>
            Done
          </button>
        </div>
      )}

      <div ref={setBox} className="w-full">
        {!config || !width ? (
          <p className="py-4 text-[15px]" style={{ color: 'var(--iven-soft)' }}>Loading dashboard…</p>
        ) : (
          <>
            {!editing && (
              <div className="mx-auto mb-2 flex justify-end" style={{ maxWidth: columns ? undefined : Math.max(drawn, 280) }}>
                <button
                  onClick={() => setSession({ original: config, past: [], future: [] })}
                  disabled={loadFailed}
                  className={`${BUTTON} -mr-3`}
                  style={{ color: 'var(--iven-soft)' }}
                >
                  <Pencil size={15} /> Edit layout
                </button>
              </div>
            )}

            {columns === 0 ? (
              <DashboardCanvas
                layout={config.layout}
                width={width}
                editing={editing}
                focusId={focusId}
                onChange={layout => change({ ...config, layout })}
                onRemove={remove}
              />
            ) : editing ? (
              <FlowEditor order={flowOrder(config)} onReorder={order => change({ ...config, order })} onAdd={add} onRemove={remove} />
            ) : (
              <div style={{ columnCount: columns, columnGap: 16 }}>
                {flowOrder(config).map(id => (
                  <div
                    key={id}
                    className="mb-4 flex break-inside-avoid flex-col overflow-hidden rounded-[18px]"
                    style={{ minHeight: WIDGET_MAP[id].minH, columnSpan: id === 'clock' ? 'all' : undefined }}
                  >
                    <WidgetBody id={id} />
                  </div>
                ))}
              </div>
            )}

            {config.widgets.length === 0 && (
              <p className="py-16 text-center text-[16px]" style={{ color: 'var(--iven-soft)' }}>
                {editing ? 'No widgets yet. Add one to get started.' : 'Nothing here yet. Choose Edit layout to add widgets.'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
