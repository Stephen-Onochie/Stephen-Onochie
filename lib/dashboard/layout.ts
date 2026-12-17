import type { SupabaseClient } from '@supabase/supabase-js'
import type { DashboardLayoutConfig } from '@/types/health'
import { DEFAULT_ENABLED, defaultLayoutFor, WIDGET_MAP } from '@/components/iven/dashboard/registry'
import { CANVAS_W, firstFree, hasOverlap, tidy } from './geometry'

export const minSize = (id: string) => ({ w: WIDGET_MAP[id]?.minW ?? 200, h: WIDGET_MAP[id]?.minH ?? 140 })

export function defaultConfig(): DashboardLayoutConfig {
  return { widgets: DEFAULT_ENABLED, layout: tidy(defaultLayoutFor(DEFAULT_ENABLED), minSize) }
}

// Legacy react-grid-layout configs stored w/h in grid units (≤12). The absolute
// layout uses pixels, so a tiny width means a stale config that must be reset.
function isLegacyGridLayout(config: DashboardLayoutConfig): boolean {
  return config.layout.some(l => l.w <= 12 && l.h <= 12)
}

// Reconcile a stored config against the current registry: drop widgets that no
// longer exist, give any enabled-but-unplaced widget the first open spot, and
// clean up a drawing whose widgets cover each other.
export function reconcile(config: DashboardLayoutConfig): DashboardLayoutConfig {
  const widgets = config.widgets.filter(id => WIDGET_MAP[id])
  const order = config.order?.filter(id => widgets.includes(id))
  if (isLegacyGridLayout(config)) {
    return { widgets, order, layout: tidy(defaultLayoutFor(widgets), minSize) }
  }
  let layout = config.layout.filter(l => widgets.includes(l.i))
  if (hasOverlap(layout)) layout = tidy(layout, minSize)
  for (const id of widgets) {
    if (!layout.some(l => l.i === id)) {
      layout = [...layout, firstFree({ i: id, ...WIDGET_MAP[id].defaultLayout }, layout, CANVAS_W)]
    }
  }
  return { widgets, order, layout }
}

// Stacking order for phones and iPads: the one set there, else reading order.
export function flowOrder(config: DashboardLayoutConfig): string[] {
  const placed = new Map(config.layout.map(l => [l.i, l]))
  const reading = config.widgets
    .filter(id => placed.has(id))
    // Rows drawn by hand are rarely level; treat tops within 40px as one row.
    .sort((a, b) => Math.round(placed.get(a)!.y / 40) - Math.round(placed.get(b)!.y / 40) || placed.get(a)!.x - placed.get(b)!.x)
  const set = (config.order ?? []).filter(id => placed.has(id))
  return [...set, ...reading.filter(id => !set.includes(id))]
}

export async function loadLayout(supabase: SupabaseClient): Promise<DashboardLayoutConfig> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return defaultConfig()

  const { data, error } = await supabase
    .from('dashboard_layouts')
    .select('layout')
    .eq('user_id', session.user.id)
    .maybeSingle()
  // Falling back to the default here would let the next edit overwrite the real one.
  if (error) throw error

  if (!data?.layout) return defaultConfig()
  return reconcile(data.layout as DashboardLayoutConfig)
}

export async function saveLayout(supabase: SupabaseClient, config: DashboardLayoutConfig): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return
  await supabase.from('dashboard_layouts').upsert({
    user_id: session.user.id,
    layout: config,
    updated_at: new Date().toISOString(),
  })
}
