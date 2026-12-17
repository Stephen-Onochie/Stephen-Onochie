'use client'

import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { HardDrive } from 'lucide-react'
import type { HistoryRange, HistoryRow, NodeStatusRow } from '@/types/compute-node'
import RangeToggle from '@/components/health/RangeToggle'
import { useIvenColors } from '@/components/health/useIvenColors'
import { isOnline, pct, tempTone } from '@/lib/compute-node/metrics'
import { fetchHistory } from '@/lib/compute-node/supabase'
import EmptyState from './EmptyState'

const RANGES: { key: HistoryRange; label: string }[] = [
  { key: '1h', label: '1H' },
  { key: '24h', label: '24H' },
  { key: '7d', label: '7D' },
]

export default function MetricsPanel({
  supabase,
  row,
  now,
  onSetup,
}: {
  supabase: SupabaseClient
  row: NodeStatusRow | null
  now: number
  onSetup: () => void
}) {
  const [range, setRange] = useState<HistoryRange>('1h')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [historyError, setHistoryError] = useState<string | null>(null)
  const host = row?.host_name
  const minuteKey = Math.floor(now / 60_000)

  useEffect(() => {
    if (!host) return
    let cancelled = false
    fetchHistory(supabase, host, range)
      .then(h => {
        if (!cancelled) {
          setHistory(h)
          setHistoryError(null)
        }
      })
      .catch(e => !cancelled && setHistoryError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [supabase, host, range, minuteKey])

  if (!row) {
    return (
      <EmptyState
        title="Waiting for the first report"
        body="Register the PC in Settings, then run the agent installer on it. Metrics appear here within seconds of the first push."
        action="Open Settings"
        onAction={onSetup}
      />
    )
  }

  const p = row.payload
  const online = isOnline(row.received_at, now)
  const ramPct = p.ram ? pct(p.ram.used_gb, p.ram.total_gb) : null
  const fans = [
    ...(p.fans ?? []),
    ...(p.gpu?.fan_rpm != null && !(p.fans ?? []).some(f => /gpu/i.test(f.name)) ? [{ name: 'GPU fan', rpm: p.gpu.fan_rpm }] : []),
  ]

  return (
    <div className="flex flex-col gap-5" style={{ opacity: online ? 1 : 0.62 }}>
      {!online && (
        <div className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>
          Showing the last values received. The PC isn’t reporting right now.
        </div>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        {p.cpu?.temp_c != null && <Kpi label="CPU temp" value={`${Math.round(p.cpu.temp_c)}°C`} tone={tempTone(p.cpu.temp_c)} sub={p.cpu.name} />}
        {p.cpu?.load_pct != null && <Kpi label="CPU load" value={`${Math.round(p.cpu.load_pct)}%`} bar={p.cpu.load_pct} />}
        {ramPct != null && p.ram && (
          <Kpi label="Memory" value={`${p.ram.used_gb.toFixed(1)} / ${Math.round(p.ram.total_gb)} GB`} bar={ramPct} />
        )}
        {p.gpu?.temp_c != null && <Kpi label="GPU temp" value={`${Math.round(p.gpu.temp_c)}°C`} tone={tempTone(p.gpu.temp_c)} sub={p.gpu.name} />}
        {p.gpu?.load_pct != null && <Kpi label="GPU load" value={`${Math.round(p.gpu.load_pct)}%`} bar={p.gpu.load_pct} />}
        {fans.map(f => (
          <Kpi key={f.name} label={f.name} value={`${Math.round(f.rpm).toLocaleString()} RPM`} />
        ))}
      </div>

      <div
        className="rounded-2xl p-5"
        style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="tabular-nums text-[11px] uppercase tracking-[0.06em]" style={{ color: 'var(--iven-accent)' }}>
            History
          </div>
          <RangeToggle<HistoryRange> value={range} onChange={setRange} options={RANGES} />
        </div>
        {historyError ? (
          <div className="text-[12px]" style={{ color: 'var(--iven-warn)' }}>{historyError}</div>
        ) : history.length < 2 ? (
          <div className="text-[12px] py-10 text-center" style={{ color: 'var(--iven-muted)' }}>
            Charts fill in after a couple of minutes of reports.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <HistoryChart
              title="Temperature °C"
              data={history}
              range={range}
              series={[
                { key: 'cpu_temp_c', label: 'CPU' },
                { key: 'gpu_temp_c', label: 'GPU' },
              ]}
            />
            <HistoryChart
              title="Load %"
              data={history}
              range={range}
              domain={[0, 100]}
              series={[
                { key: 'cpu_load_pct', label: 'CPU' },
                { key: 'gpu_load_pct', label: 'GPU' },
                { key: 'ram_used_pct', label: 'RAM' },
              ]}
            />
          </div>
        )}
      </div>

      {p.disks && p.disks.length > 0 && (
        <div className="rounded-2xl p-5" style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}>
          <div className="tabular-nums text-[11px] uppercase tracking-[0.06em] mb-4" style={{ color: 'var(--iven-accent)' }}>
            Storage
          </div>
          <div className="flex flex-col gap-4">
            {p.disks.map(d => {
              const used = pct(d.used_gb, d.total_gb)
              return (
                <div key={d.letter}>
                  <div className="flex items-baseline justify-between gap-3 mb-1.5">
                    <span className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-text)' }}>
                      <HardDrive size={14} style={{ color: 'var(--iven-muted)' }} />
                      <span className="tabular-nums font-semibold">{d.letter}:</span>
                      {d.label && <span style={{ color: 'var(--iven-muted)' }}>{d.label}</span>}
                      {d.temp_c != null && <span className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>{Math.round(d.temp_c)}°C</span>}
                    </span>
                    <span className="tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>
                      {(d.total_gb - d.used_gb).toFixed(0)} GB free of {d.total_gb.toFixed(0)} GB
                    </span>
                  </div>
                  <Bar value={used} />
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function Bar({ value }: { value: number }) {
  const color = value >= 90 ? '#B5532E' : value >= 75 ? 'var(--iven-warn)' : 'var(--iven-accent)'
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--iven-grid)' }} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  )
}

function Kpi({ label, value, sub, tone, bar }: { label: string; value: string; sub?: string; tone?: 'ok' | 'warm' | 'hot'; bar?: number }) {
  const color = tone === 'hot' ? '#B5532E' : tone === 'warm' ? 'var(--iven-warn)' : 'var(--iven-text)'
  return (
    <div className="rounded-xl p-4 flex flex-col gap-1.5" style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)' }}>
      <div className="tabular-nums text-[11px] uppercase tracking-[0.06em]" style={{ color: 'var(--iven-muted)' }}>
        {label}
      </div>
      <div className="tabular-nums text-[24px] font-semibold leading-none" style={{ color }}>
        {value}
      </div>
      {sub && <div className="text-[11px] truncate" style={{ color: 'var(--iven-muted)' }}>{sub}</div>}
      {bar != null && <div className="mt-1"><Bar value={bar} /></div>}
    </div>
  )
}

function fmtTick(iso: string, range: HistoryRange) {
  const d = new Date(iso)
  return range === '7d'
    ? d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' })
    : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })
}

function HistoryChart({
  title,
  data,
  series,
  range,
  domain,
}: {
  title: string
  data: HistoryRow[]
  series: { key: keyof HistoryRow; label: string }[]
  range: HistoryRange
  domain?: [number, number]
}) {
  const colors = useIvenColors()
  const palette = [colors.accent, colors.muted, colors.good]
  const shown = useMemo(() => series.filter(s => data.some(r => r[s.key] != null)), [series, data])
  if (shown.length === 0) return null

  return (
    <div>
      <div className="text-[12px] mb-2" style={{ color: 'var(--iven-muted)' }}>{title}</div>
      <ResponsiveContainer width="100%" height={190}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={colors.grid} strokeOpacity={0.45} vertical={false} />
          <XAxis
            dataKey="bucket"
            tickFormatter={v => fmtTick(v, range)}
            tick={{ fill: colors.muted, fontSize: 10 }}
            stroke={colors.grid}
            minTickGap={40}
          />
          <YAxis domain={domain ?? ['dataMin - 3', 'dataMax + 3']} tick={{ fill: colors.muted, fontSize: 10 }} stroke={colors.grid} allowDecimals={false} />
          <Tooltip
            contentStyle={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 8, fontSize: 11, color: colors.text }}
            labelFormatter={v => new Date(String(v)).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            formatter={(v: unknown) => (typeof v === 'number' ? Math.round(v * 10) / 10 : String(v))}
          />
          <Legend wrapperStyle={{ fontSize: 11, color: colors.muted }} iconType="plainline" />
          {shown.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={palette[i % palette.length]} strokeWidth={i === 0 ? 2.2 : 1.6} dot={false} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
