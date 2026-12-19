import type { CSSProperties } from 'react'

export const card: CSSProperties = {
  background: 'var(--iven-surface)',
  border: '1px solid var(--iven-grid)',
  borderRadius: 14,
}

export const label: CSSProperties = {
  color: 'var(--iven-muted)',
  letterSpacing: '0.06em',
}

export const field: CSSProperties = {
  background: 'var(--iven-bg)',
  border: '1px solid var(--iven-muted)',
  color: 'var(--iven-text)',
}

export const primaryButton: CSSProperties = { background: 'var(--iven-text)', color: 'var(--iven-bg)' }

export const quietButton: CSSProperties = { border: '1px solid var(--iven-muted)', color: 'var(--iven-text)' }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function shortDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()
  return `${WEEKDAYS[dow]} ${MONTHS[m - 1]} ${d}`
}

export function minutesLabel(mins: number) {
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export function CourseTag({ code, color, name }: { code: string; color: string; name?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block w-2.5 h-2.5 rounded-full flex-none" style={{ background: color }} />
      <span className="tabular-nums text-[11px] font-semibold uppercase" style={label}>
        {code}{name ? ` · ${name}` : ''}
      </span>
    </span>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-5 text-sm" style={{ ...card, color: 'var(--iven-muted)' }}>
      {children}
    </div>
  )
}
