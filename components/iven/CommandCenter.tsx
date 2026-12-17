'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { onCommand, type CommandMode } from './command'

// Loaded on first use: these pull in the task store, which opens a realtime
// connection that most pages don't need.
const SearchPalette = dynamic(() => import('./SearchPalette'), { ssr: false })
const QuickCapture = dynamic(() => import('./QuickCapture'), { ssr: false })

// Cmd/Ctrl+K searches every app and task from anywhere; the phone's + button
// and "Add a task" open the capture sheet.
export default function CommandCenter() {
  const [mode, setMode] = useState<CommandMode | null>(null)

  useEffect(() => {
    const off = onCommand(setMode)
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMode(m => (m === 'search' ? null : 'search'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      off()
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  if (mode === 'search') return <SearchPalette onClose={() => setMode(null)} />
  if (mode === 'add') return <QuickCapture onClose={() => setMode(null)} />
  return null
}
