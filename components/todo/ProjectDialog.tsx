'use client'

import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Trash2 } from 'lucide-react'
import { useIvenDarkMode } from '@/components/iven/IvenDarkModeContext'
import type { TodoList } from '@/types/todo'

const EMOJI_CHOICES = ['🗂️', '💼', '🎓', '🏠', '👨‍👩‍👧', '💪', '📊', '🛒', '💡', '✈️', '📚', '🎯', '🔧']

// Create a project, or rename / re-icon / delete an existing one.
export default function ProjectDialog({
  project,
  onClose,
  onSave,
  onDelete,
}: {
  project: TodoList | null
  onClose: () => void
  onSave: (name: string, emoji: string) => void
  onDelete?: () => void
}) {
  const { dark } = useIvenDarkMode()
  const [name, setName] = useState(project?.name ?? '')
  const [emoji, setEmoji] = useState(project?.emoji ?? EMOJI_CHOICES[0])
  const [confirming, setConfirming] = useState(false)

  function save() {
    const trimmed = name.trim()
    if (trimmed) onSave(trimmed, emoji)
  }

  return (
    <Dialog.Root open onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50" style={{ background: 'rgba(0,0,0,0.4)' }} />
        <Dialog.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[18px] p-6"
          style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}
        >
          <Dialog.Title className="mb-4 font-playfair text-lg" style={{ color: 'var(--iven-text)' }}>
            {project ? 'Edit project' : 'New project'}
          </Dialog.Title>

          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && save()}
            placeholder="Project name"
            aria-label="Project name"
            className="mb-4 w-full rounded-lg px-3 py-2 font-inter text-[15px] outline-none"
            style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
          />

          <div className="mb-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
            {EMOJI_CHOICES.map(e => (
              <button
                key={e}
                role="radio"
                aria-checked={emoji === e}
                onClick={() => setEmoji(e)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-lg"
                style={{
                  background: emoji === e ? 'var(--iven-accent)' : 'var(--iven-bg)',
                  border: `1px solid ${emoji === e ? 'var(--iven-accent)' : 'var(--iven-grid)'}`,
                }}
              >
                {e}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            {project && onDelete ? (
              confirming ? (
                <button
                  onClick={onDelete}
                  className="rounded-lg px-3 py-2 font-mono text-[10px] tracking-[1px]"
                  style={{ color: 'var(--iven-warn)', border: '1px solid var(--iven-warn)', background: 'transparent' }}
                >
                  DELETE · TASKS MOVE TO INBOX
                </button>
              ) : (
                <button
                  onClick={() => setConfirming(true)}
                  className="flex items-center gap-1 font-mono text-[10px] tracking-[1px]"
                  style={{ color: 'var(--iven-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <Trash2 size={13} /> DELETE
                </button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="rounded-lg px-4 py-2 font-mono text-[10px] tracking-[1.5px]"
                style={{ background: 'transparent', color: 'var(--iven-muted)', border: '1px solid var(--iven-border)' }}
              >
                CANCEL
              </button>
              <button
                onClick={save}
                disabled={!name.trim()}
                className="rounded-lg px-4 py-2 font-mono text-[10px] font-semibold tracking-[1.5px] disabled:opacity-50"
                style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)', border: 'none' }}
              >
                SAVE
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
