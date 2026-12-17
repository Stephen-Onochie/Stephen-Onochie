'use client'

import { useEffect } from 'react'
import { useIvenDarkMode } from './IvenDarkModeContext'
import IvenSidebar from './IvenSidebar'
import MobileNav from './MobileNav'
import CommandCenter from './CommandCenter'
import NoticeToast from './NoticeToast'
import StandingTimerEventToast from './StandingTimerEventToast'
import { useStandingTimerEngine } from '@/hooks/useStandingTimerEngine'
import { markOwnerBrowser } from '@/lib/site-analytics/visitor'

export default function IvenShell({ children, sidebarOrder }: { children: React.ReactNode; sidebarOrder: string[] }) {
  const { dark } = useIvenDarkMode()
  useStandingTimerEngine()
  useEffect(markOwnerBrowser, [])

  return (
    <div
      data-iven-theme={dark ? 'dark' : 'light'}
      className="flex overflow-hidden"
      style={{ height: '100dvh', background: 'var(--iven-bg)', color: 'var(--iven-text)' }}
    >
      <IvenSidebar initialOrder={sidebarOrder} />
      <main
        className="flex-1 overflow-y-auto"
        style={{ minWidth: 0, paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'var(--iven-dock)' }}
      >
        {children}
      </main>
      <MobileNav order={sidebarOrder} />
      <CommandCenter />
      <NoticeToast />
      <StandingTimerEventToast />
    </div>
  )
}
