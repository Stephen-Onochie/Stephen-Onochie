import { z } from 'zod'
import type { HistoryRange, MetricsPayload } from '@/types/compute-node'

export const ONLINE_WINDOW_MS = 35_000
export const DEFAULT_HOST = 'STEPHENPC'

const num = z.number().finite().nullable().optional().catch(undefined)

const payloadSchema = z.object({
  recorded_at: z.string().catch(''),
  agent_version: z.string().optional().catch(undefined),
  uptime_s: z.number().nonnegative().optional().catch(undefined),
  cpu: z.object({ name: z.string().optional().catch(undefined), temp_c: num, load_pct: num }).optional().catch(undefined),
  ram: z.object({ used_gb: z.number(), total_gb: z.number().positive() }).optional().catch(undefined),
  gpu: z
    .object({ name: z.string().optional().catch(undefined), temp_c: num, load_pct: num, fan_rpm: num })
    .optional()
    .catch(undefined),
  fans: z.array(z.object({ name: z.string(), rpm: z.number().nonnegative() })).optional().catch(undefined),
  disks: z
    .array(
      z.object({
        letter: z.string(),
        label: z.string().nullable().optional(),
        used_gb: z.number().nonnegative(),
        total_gb: z.number().positive(),
        temp_c: z.number().nullable().optional(),
      })
    )
    .optional()
    .catch(undefined),
})

// The payload is written by the PC agent, so read it defensively: a field
// that's missing or malformed just hides its card.
export function normalizePayload(raw: unknown): MetricsPayload {
  const parsed = payloadSchema.safeParse(raw ?? {})
  return parsed.success ? (parsed.data as MetricsPayload) : { recorded_at: '' }
}

export function isOnline(receivedAt: string | null | undefined, now: number): boolean {
  if (!receivedAt) return false
  const t = Date.parse(receivedAt)
  return Number.isFinite(t) && now - t <= ONLINE_WINDOW_MS
}

export function formatUptime(seconds: number | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds)) return null
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function formatAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return 'never'
  const diff = Math.max(0, now - Date.parse(iso))
  const s = Math.round(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

export const RANGE_MS: Record<HistoryRange, number> = {
  '1h': 3_600_000,
  '24h': 86_400_000,
  '7d': 604_800_000,
}

export function historySince(range: HistoryRange, now: number): string {
  return new Date(now - RANGE_MS[range]).toISOString()
}

// 7 days at one row a minute is ~10k rows; the chart only needs a few hundred
// points, and PostgREST caps a read at 1000.
export function downsample<T>(rows: T[], max = 360): T[] {
  if (rows.length <= max) return rows
  const step = rows.length / max
  const out: T[] = []
  for (let i = 0; i < max; i++) out.push(rows[Math.floor(i * step)])
  if (out[out.length - 1] !== rows[rows.length - 1]) out.push(rows[rows.length - 1])
  return out
}

export function pct(used: number, total: number): number {
  return total > 0 ? Math.round((used / total) * 1000) / 10 : 0
}

export function tempTone(c: number | null | undefined): 'ok' | 'warm' | 'hot' {
  if (c == null) return 'ok'
  if (c >= 85) return 'hot'
  if (c >= 70) return 'warm'
  return 'ok'
}
