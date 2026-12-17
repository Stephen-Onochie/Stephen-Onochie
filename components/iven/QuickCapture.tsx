'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useIvenDarkMode } from './IvenDarkModeContext'
import Composer from '@/components/todo/Composer'
import { notify } from '@/lib/notices'
import { formatDue } from '@/lib/todo/dates'
import { useTodos } from '@/lib/todo/store'

// The + button: one field at the bottom of the screen, above the keyboard.
// Stays open after each add so a run of tasks goes in without reopening it.
export default function QuickCapture({ onClose }: { onClose: () => void }) {
  const { dark } = useIvenDarkMode()
  const { lists, actions } = useTodos()

  return (
    <Dialog.Root open onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40" />
        <Dialog.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[91] mx-auto max-w-xl rounded-t-2xl p-4 font-ui sm:bottom-auto sm:top-[14vh] sm:rounded-2xl"
          style={{
            background: 'var(--iven-raised)',
            color: 'var(--iven-text)',
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <Dialog.Title className="sr-only">Add a task</Dialog.Title>
          <Composer
            autoFocus
            expanded
            view="today"
            lists={lists}
            onAdd={async input => {
              if (await actions.addTask(input)) {
                notify({ kind: 'info', message: input.due_at ? `Added for ${formatDue(input.due_at)}` : 'Added to your inbox' }, 2500)
              } else {
                notify({ kind: 'error', message: `“${input.title}” wasn't added. Try again.` }, 8000)
              }
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
