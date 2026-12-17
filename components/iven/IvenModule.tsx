'use client'

import { usePathname } from 'next/navigation'
import { NAV_APPS, navItemFor } from './nav-registry'

interface IvenModuleProps {
  title: string
  right?: React.ReactNode
  children: React.ReactNode
  dark?: boolean
}

// The module number is the app's place in the registry (Home is 01), so two
// apps can never share one.
export default function IvenModule({ title, right, children, dark }: IvenModuleProps) {
  const item = navItemFor(usePathname())
  const number = item ? NAV_APPS.indexOf(item) + 2 : null
  return (
    <div
      data-iven-theme={dark ? 'dark' : undefined}
      className="flex min-h-full flex-col px-4 py-5 sm:p-8"
      style={dark ? { background: 'var(--iven-bg)', color: 'var(--iven-text)', minHeight: '100%' } : { minHeight: '100%' }}
    >
      <div className="mb-5 sm:mb-6">
        {number && (
          <div
            className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[3px]"
            style={{ color: 'var(--iven-accent)' }}
          >
            MODULE {String(number).padStart(2, '0')}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h1 className="m-0 font-playfair text-[26px] font-bold sm:text-[32px]" style={{ color: 'var(--iven-text)' }}>
            {title}
          </h1>
          <div className="h-px min-w-6 flex-1" style={{ background: 'var(--iven-grid)' }} />
          {right && <div>{right}</div>}
        </div>
      </div>
      {children}
    </div>
  )
}
