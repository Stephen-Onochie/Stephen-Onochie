'use client'

import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { CalendarOff, Check, Repeat } from 'lucide-react'
import { useIvenDarkMode } from '@/components/iven/IvenDarkModeContext'
import { dayChoices, dueFromParts, dueParts, moveToDay } from '@/lib/todo/dates'
import { RECURRENCE_PRESETS, describeRecurrence } from '@/lib/todo/recurrence'

const ITEM =
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] hover:bg-[var(--iven-hair)] td-focus'

// Every place a task is given a date uses this: common days are one tap, and
// anything else is the device's own date and time pickers.
export default function WhenMenu({
  due,
  onChange,
  rrule,
  onRepeat,
  children,
  align = 'end',
  open,
  onOpenChange,
}: {
  due: string | null
  onChange: (due: string | null, label: string) => void
  rrule?: string | null
  onRepeat?: (rrule: string | null) => void
  children: React.ReactNode
  align?: 'start' | 'end'
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { dark } = useIvenDarkMode()
  const [innerOpen, setInnerOpen] = useState(false)
  const isOpen = open ?? innerOpen
  const setOpen = onOpenChange ?? setInnerOpen
  const { date, time } = dueParts(due)
  const presets = RECURRENCE_PRESETS
  const custom = !!rrule && !presets.some(p => p.rrule === rrule)

  function pick(next: string | null, label: string) {
    onChange(next, label)
    setOpen(false)
  }

  return (
    <Popover.Root open={isOpen} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          align={align}
          sideOffset={6}
          collisionPadding={10}
          aria-label="When"
          // Portals still bubble React events, and the row underneath drags.
          onMouseDown={e => e.stopPropagation()}
          onTouchStart={e => e.stopPropagation()}
          onTouchMove={e => e.stopPropagation()}
          onKeyDown={e => e.stopPropagation()}
          className="z-[96] max-h-[var(--radix-popover-content-available-height)] w-[312px] overflow-y-auto rounded-xl p-1.5 font-ui"
          style={{
            background: 'var(--iven-raised)',
            color: 'var(--iven-text)',
            border: '1px solid var(--iven-hair)',
            boxShadow: '0 16px 44px rgba(0,0,0,0.22)',
          }}
        >
          {dayChoices().map(c => (
            <button key={c.id} className={ITEM} onClick={() => pick(moveToDay(due, c.date), c.label.toLowerCase())}>
              <span className="flex-1">{c.label}</span>
              {date === c.date ? (
                <Check size={16} style={{ color: 'var(--iven-accent)' }} aria-label="Selected" />
              ) : (
                <span className="text-[13px]" style={{ color: 'var(--iven-soft)' }}>{c.hint}</span>
              )}
            </button>
          ))}
          {due && (
            <button className={ITEM} onClick={() => pick(null, 'no date')}>
              <span className="flex-1">No date</span>
              <CalendarOff size={16} style={{ color: 'var(--iven-soft)' }} aria-hidden />
            </button>
          )}

          <div className="mt-1.5 grid grid-cols-[1fr_124px] gap-2 px-1.5 pb-1.5 pt-3" style={{ borderTop: '1px solid var(--iven-hair)' }}>
            <input
              type="date"
              aria-label="Date"
              value={date}
              onChange={e => e.target.value && onChange(dueFromParts(e.target.value, time), 'a new day')}
              className="td-field min-w-0 !px-2"
            />
            <input
              type="time"
              aria-label="Time, optional"
              value={time}
              disabled={!date}
              onChange={e => onChange(dueFromParts(date, e.target.value), 'a new time')}
              className="td-field min-w-0 !px-2 disabled:opacity-40"
            />
          </div>

          {onRepeat && (
            <label className="flex items-center gap-3 px-1.5 pb-1.5">
              <Repeat size={16} style={{ color: 'var(--iven-soft)' }} aria-hidden />
              <select
                aria-label="Repeat"
                value={rrule ?? ''}
                onChange={e => onRepeat(e.target.value || null)}
                className="td-field min-w-0 flex-1"
              >
                <option value="">Doesn’t repeat</option>
                {presets.map(p => (
                  <option key={p.id} value={p.rrule}>{p.label}</option>
                ))}
                {custom && <option value={rrule!}>{describeRecurrence(rrule!)}</option>}
              </select>
            </label>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
