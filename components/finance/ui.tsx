'use client'

import { createContext, useContext } from 'react'

export const HideAmounts = createContext(false)

export const card: React.CSSProperties = { background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', borderRadius: 14 }
export const field: React.CSSProperties = { background: 'var(--iven-bg)', border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }
export const fieldClass = 'w-full min-h-[44px] rounded-lg px-3 py-2 text-[16px] sm:text-[15px]'
export const button = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-[14px] font-semibold disabled:opacity-50'
export const primary: React.CSSProperties = { background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }
export const secondary: React.CSSProperties = { border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }
export const soft: React.CSSProperties = { color: 'var(--iven-soft)' }

const FMT = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** Money in gets a plus sign; money out is shown plain, as bank apps do. */
export function Money({ value, className = '' }: { value: number; className?: string }) {
  const hidden = useContext(HideAmounts)
  return (
    <span className={`tabular-nums ${className}`}>
      {hidden ? <span aria-label="Amount hidden">$•••</span> : `${value > 0 ? '+' : ''}${FMT.format(Math.abs(value))}`}
    </span>
  )
}

export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error ?? `That didn't work (error ${res.status}).`)
  return json as T
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')
