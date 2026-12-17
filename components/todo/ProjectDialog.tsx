'use client'

import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Trash2 } from 'lucide-react'
import { useIvenDarkMode } from '@/components/iven/IvenDarkModeContext'
import { LIST_COLORS } from '@/lib/todo/supabase'
import type { TodoList } from '@/types/todo'

// Create a project, or rename / recolor / delete an existing one.
export default function ProjectDialog({
  project,
  onClose,
  onSave,
  onDelete,
}: {
  project: TodoList | null
  onClose: () => void
  onSave: (name: string, color: string) => void
  onDelete?: () => void
}) {
  const { dark } = useIvenDarkMode()
  const [name, setName] = useState(project?.name ?? '')
  const [color, setColor] = useState(project?.color ?? LIST_COLORS[0])
  const [confirming, setConfirming] = useState(false)

  function save() {
    const trimmed = name.trim()
    if (trimmed) onSave(trimmed, color)
  }

  return (
    <Dialog.Root open onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40" />
        <Dialog.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          aria-describedby={undefined}
          className="fixed left-1/2 top-[18vh] z-[91] w-[92vw] max-w-sm -translate-x-1/2 rounded-2xl p-5 font-ui"
          style={{ background: 'var(--iven-raised)', color: 'var(--iven-text)' }}
        >
          <Dialog.Title className="mb-4 text-[19px] font-semibold">{project ? 'Edit project' : 'New project'}</Dialog.Title>
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && save()}
            placeholder="Name"
            aria-label="Project name"
            className="td-field mb-4 !h-11 w-full !text-[16px]"
          />
          <div className="mb-5 flex flex-wrap gap-1" role="radiogroup" aria-label="Color">
            {Array.from(new Set([...LIST_COLORS, color])).map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={color === c}
                aria-label={`Color ${i + 1}`}
                onClick={() => setColor(c)}
                className="td-focus flex h-11 w-9 items-center justify-center rounded-lg"
              >
                <span
                  className="h-6 w-6 rounded-full"
                  style={{ background: c, outline: color === c ? '2px solid var(--iven-text)' : undefined, outlineOffset: 2 }}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {onDelete && (
              <button
                onClick={() => (confirming ? onDelete() : setConfirming(true))}
                className="td-focus mr-auto flex min-h-11 items-center gap-2 rounded-lg px-2 text-left text-[14px] leading-tight"
                style={{ color: 'var(--iven-late)' }}
              >
                <Trash2 size={16} className="flex-shrink-0" aria-hidden />
                {confirming ? 'Delete and keep its tasks' : 'Delete'}
              </button>
            )}
            <button onClick={onClose} className="td-focus ml-auto min-h-11 rounded-lg px-4 text-[15px]">Cancel</button>
            <button
              onClick={save}
              disabled={!name.trim()}
              className="td-focus min-h-11 rounded-lg px-5 text-[15px] font-semibold disabled:opacity-50"
              style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
            >
              Save
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
