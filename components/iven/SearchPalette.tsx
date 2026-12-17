'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'
import { CheckSquare, Plus, Search } from 'lucide-react'
import { useIvenDarkMode } from './IvenDarkModeContext'
import { HOME_NAV_ITEM, NAV_APPS, navName } from './nav-registry'
import { notify } from '@/lib/notices'
import { formatDue } from '@/lib/todo/dates'
import { resolveQuickAdd } from '@/lib/todo/quick-add'
import { useTodos } from '@/lib/todo/store'

const ROW =
  'mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-[15px] aria-selected:bg-[var(--iven-hair)]'

export default function SearchPalette({ onClose }: { onClose: () => void }) {
  const { dark } = useIvenDarkMode()
  const router = useRouter()
  const { todos, lists, actions } = useTodos()
  const [search, setSearch] = useState('')
  const text = search.trim()

  function go(href: string) {
    onClose()
    router.push(href)
  }

  async function add() {
    onClose()
    const input = await resolveQuickAdd(text, { lists, view: 'all' })
    if (!input) return
    if (await actions.addTask(input)) {
      notify({
        kind: 'info',
        message: input.due_at ? `Added for ${formatDue(input.due_at)}` : 'Added to your inbox',
        href: '/apps/todo',
        hrefLabel: 'View',
      })
    } else {
      notify({ kind: 'error', message: `“${input.title}” wasn't added. Try again.` }, 8000)
    }
  }

  return (
    <Dialog.Root open onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40" />
        <Dialog.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          aria-describedby={undefined}
          className="fixed left-1/2 top-[max(12px,12vh)] z-[91] w-[94vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl font-ui"
          style={{ background: 'var(--iven-raised)', color: 'var(--iven-text)', boxShadow: '0 24px 70px rgba(0,0,0,0.35)' }}
        >
          <Dialog.Title className="sr-only">Search apps and tasks</Dialog.Title>
          <Command label="Search apps and tasks">
      <div className="flex items-center gap-3 px-5" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
        <Search size={18} style={{ color: 'var(--iven-soft)' }} aria-hidden />
        <Command.Input
          autoFocus
          value={search}
          onValueChange={setSearch}
          placeholder="Open an app, find a task, or type a new one"
          className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
        />
      </div>
      <Command.List className="max-h-[56vh] overflow-y-auto py-2">
        <Command.Group>
          {[HOME_NAV_ITEM, ...NAV_APPS].map(item => (
            <Command.Item
              key={item.id}
              value={`app ${navName(item)} ${item.id}`}
              keywords={[item.label]}
              onSelect={() => go(item.href)}
              className={ROW}
            >
              <item.icon size={18} strokeWidth={1.7} style={{ color: 'var(--iven-soft)' }} aria-hidden />
              {navName(item)}
            </Command.Item>
          ))}
        </Command.Group>
        {text && (
          <Command.Group>
            {todos
              .filter(t => !t.completed)
              .map(t => (
                <Command.Item
                  key={t.id}
                  value={`task ${t.title} ${t.id}`}
                  onSelect={() => go(`/apps/todo?view=all&task=${t.parent_task_id ?? t.id}`)}
                  className={ROW}
                >
                  <CheckSquare size={18} strokeWidth={1.7} style={{ color: 'var(--iven-soft)' }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  {t.due_at && (
                    <span className="flex-shrink-0 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
                      {formatDue(t.due_at)}
                    </span>
                  )}
                </Command.Item>
              ))}
          </Command.Group>
        )}
        {text && (
          <Command.Group forceMount>
            <Command.Item forceMount value={`add ${text}`} onSelect={() => void add()} className={ROW}>
              <Plus size={18} style={{ color: 'var(--iven-accent)' }} aria-hidden />
              <span className="min-w-0 flex-1 truncate">Add task “{text}”</span>
            </Command.Item>
          </Command.Group>
        )}
      </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
