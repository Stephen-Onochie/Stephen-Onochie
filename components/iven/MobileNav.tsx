'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CheckSquare, Grid2x2, LayoutDashboard, LogOut, Moon, Plus, Search, Sun, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useIvenDarkMode } from './IvenDarkModeContext'
import { NAV_APPS, navItemFor, navName } from './nav-registry'
import { openCommand } from './command'

const TAB = 'flex h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium'

// Phones: a tab bar instead of the sidebar, which took a fifth of the screen.
export default function MobileNav({ order }: { order: string[] }) {
  const pathname = usePathname()
  const router = useRouter()
  const { dark, toggleDark } = useIvenDarkMode()
  const [open, setOpen] = useState(false)
  const current = navItemFor(pathname)

  useEffect(() => setOpen(false), [pathname])

  const items = order.flatMap(id => NAV_APPS.find(a => a.id === id) ?? [])
  const color = (on: boolean) => ({ color: on ? 'var(--iven-text)' : 'var(--iven-soft)' })

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex font-ui md:hidden"
      style={{
        background: 'var(--iven-bg)',
        borderTop: '1px solid var(--iven-hair)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <Link href="/apps" className={TAB} style={color(pathname === '/apps')} aria-current={pathname === '/apps' ? 'page' : undefined}>
        <LayoutDashboard size={22} strokeWidth={pathname === '/apps' ? 2.1 : 1.6} aria-hidden />
        Home
      </Link>
      <Link href="/apps/todo" className={TAB} style={color(current?.id === 'todo')} aria-current={current?.id === 'todo' ? 'page' : undefined}>
        <CheckSquare size={22} strokeWidth={current?.id === 'todo' ? 2.1 : 1.6} aria-hidden />
        To-do
      </Link>
      <div className="flex flex-1 items-center justify-center">
        <button
          onClick={() => openCommand('add')}
          aria-label="Add a task"
          className="flex h-11 w-14 items-center justify-center rounded-2xl"
          style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
        >
          <Plus size={24} strokeWidth={2.2} />
        </button>
      </div>
      <button onClick={() => openCommand('search')} className={TAB} style={color(false)}>
        <Search size={22} strokeWidth={1.6} aria-hidden />
        Search
      </button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={TAB} style={color(open || (!!current && current.id !== 'todo'))}>
          <Grid2x2 size={22} strokeWidth={1.6} aria-hidden />
          Apps
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/40" />
          <Dialog.Content
            data-iven-theme={dark ? 'dark' : 'light'}
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-[81] max-h-[86dvh] overflow-y-auto rounded-t-2xl px-4 pt-4 font-ui"
            style={{
              background: 'var(--iven-raised)',
              color: 'var(--iven-text)',
              paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="mb-2 flex items-center justify-between pl-2">
              <Dialog.Title className="text-[20px] font-semibold">Apps</Dialog.Title>
              <Dialog.Close aria-label="Close" className="flex h-11 w-11 items-center justify-center">
                <X size={20} />
              </Dialog.Close>
            </div>
            <ul className="m-0 grid list-none grid-cols-3 gap-1 p-0 min-[430px]:grid-cols-4">
              {items.map(item => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-xl px-1 text-center text-[13px] leading-tight"
                    style={current?.id === item.id ? { background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' } : undefined}
                  >
                    <item.icon size={24} strokeWidth={1.6} aria-hidden />
                    {navName(item)}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2 pt-3" style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <button onClick={toggleDark} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-[14px]">
                {dark ? <Sun size={17} /> : <Moon size={17} />} {dark ? 'Light mode' : 'Dark mode'}
              </button>
              <button
                onClick={async () => {
                  await createClient().auth.signOut()
                  router.push('/login')
                }}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-[14px]"
              >
                <LogOut size={17} /> Sign out
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </nav>
  )
}
