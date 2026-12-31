'use client'

import { useContext, useState } from 'react'
import { HideAmounts, Money, soft } from './ui'

const SHORT = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** This month's running total against last month's. */
export function PaceChart({ now, before, days }: { now: number[]; before: number[]; days: number }) {
  const hidden = useContext(HideAmounts)
  const [at, setAt] = useState<number | null>(null)
  const W = 600
  const H = 170
  const max = Math.max(1, ...now, ...before) * 1.08
  const x = (i: number) => 4 + (i / Math.max(1, days - 1)) * (W - 8)
  const y = (v: number) => H - 6 - (Math.max(0, v) / max) * (H - 16)
  const line = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('')
  const day = at ?? now.length - 1
  const move = (clientX: number, el: Element) => {
    const box = el.getBoundingClientRect()
    setAt(Math.min(days - 1, Math.max(0, Math.round(((clientX - box.left) / box.width) * (days - 1)))))
  }
  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px]" style={soft}>
        <span className="font-semibold" style={{ color: 'var(--iven-text)' }}>Day {day + 1}</span>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded" style={{ background: 'var(--fin-1)' }} />This month {now[day] === undefined ? '—' : <Money value={-now[day]} />}</span>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded" style={{ background: 'var(--iven-muted)' }} />Last month <Money value={-(before[day] ?? before[before.length - 1] ?? 0)} /></span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y" role="img" aria-label="Running spending total by day, this month against last month"
        onPointerMove={e => move(e.clientX, e.currentTarget)} onPointerDown={e => move(e.clientX, e.currentTarget)} onPointerLeave={() => setAt(null)}>
        {[0.5, 1].map(f => <line key={f} x1="0" x2={W} y1={y(max * f / 1.08)} y2={y(max * f / 1.08)} stroke="var(--iven-grid)" />)}
        {!hidden && [0.5, 1].map(f => <text key={f} x="4" y={y(max * f / 1.08) - 5} fontSize="13" fill="var(--iven-soft)">{SHORT.format(max * f / 1.08)}</text>)}
        <path d={line(before)} fill="none" stroke="var(--iven-muted)" strokeWidth="2" />
        <path d={line(now)} fill="none" stroke="var(--fin-1)" strokeWidth="3" strokeLinejoin="round" />
        {at !== null && <line x1={x(day)} x2={x(day)} y1="0" y2={H} stroke="var(--iven-muted)" strokeDasharray="3 3" />}
        {now[day] !== undefined && <circle cx={x(day)} cy={y(now[day])} r="5" fill="var(--fin-1)" stroke="var(--iven-surface)" strokeWidth="2" />}
      </svg>
    </figure>
  )
}

export function Donut({ slices, total }: { slices: { id: string; name: string; value: number; color: string }[]; total: number }) {
  const [on, setOn] = useState<string | null>(null)
  const R = 70
  const C = 2 * Math.PI * R
  const sum = slices.reduce((n, s) => n + s.value, 0) || 1
  const gap = slices.length > 1 ? 3 : 0
  const arcs = slices.map((s, i) => ({ ...s, start: (slices.slice(0, i).reduce((n, p) => n + p.value, 0) / sum) * C, len: (s.value / sum) * C }))
  const picked = slices.find(s => s.id === on)
  return (
    <div className="relative mx-auto w-full max-w-[240px]">
      <svg viewBox="0 0 180 180" className="block w-full" role="img" aria-label="Spending by category; the list beside it has the amounts">
        <g transform="rotate(-90 90 90)">
          {arcs.map(a => (
            <circle key={a.id} cx="90" cy="90" r={R} fill="none" stroke={a.color} strokeWidth={on === a.id ? 26 : 22}
              strokeDasharray={`${Math.max(1, a.len - gap)} ${C}`} strokeDashoffset={-a.start}
              onPointerEnter={() => setOn(a.id)} onPointerDown={() => setOn(a.id)} onPointerLeave={() => setOn(null)} />
          ))}
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-14 text-center">
        <span className="text-[13px] leading-tight" style={soft}>{picked?.name ?? 'Spent'}</span>
        <Money value={-(picked?.value ?? total)} className="text-[19px] font-bold" />
      </div>
    </div>
  )
}

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function HeatMonth({ month, days, selected, onSelect }: { month: string; days: number[]; selected: number | null; onSelect: (day: number | null) => void }) {
  const hidden = useContext(HideAmounts)
  const lead = new Date(`${month}-01T12:00:00Z`).getUTCDay()
  // The scale stops at the 90th percentile so one big day doesn't wash out the rest.
  const spent = days.filter(d => d > 0).sort((a, b) => a - b)
  const top = spent[Math.floor(spent.length * 0.9)] || 1
  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEK.map((d, i) => <span key={i} aria-hidden="true" className="text-center text-[13px]" style={soft}>{d}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
      {days.map((v, i) => {
        const share = v > 0 ? 12 + Math.min(1, v / top) * 78 : 0
        return (
          <button key={i} type="button" aria-pressed={selected === i + 1} onClick={() => onSelect(selected === i + 1 ? null : i + 1)}
            aria-label={`${month}-${String(i + 1).padStart(2, '0')}${hidden ? '' : `, ${SHORT.format(Math.max(0, v))}`}`}
            className="flex min-h-[44px] flex-col items-center justify-center rounded-md text-[13px] tabular-nums"
            style={{
              background: `color-mix(in srgb, var(--fin-heat) ${share}%, var(--iven-bg))`,
              color: share > 62 ? 'var(--iven-bg)' : 'var(--iven-text)',
              outline: selected === i + 1 ? '2px solid var(--iven-text)' : undefined,
            }}>
            <span>{i + 1}</span>
            {v >= 1 && !hidden && <span className="hidden text-[12px] sm:block">{SHORT.format(v)}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Bar({ value, max, over }: { value: number; max: number; over?: boolean }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full" style={{ background: 'var(--iven-grid)' }}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, (value / (max || 1)) * 100))}%`, background: over ? 'var(--iven-late)' : 'var(--iven-accent)' }} />
    </div>
  )
}
