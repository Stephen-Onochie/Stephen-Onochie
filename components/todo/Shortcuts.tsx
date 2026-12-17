'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useIvenDarkMode } from '@/components/iven/IvenDarkModeContext'

const KEYS: [string, string][] = [
  ['N', 'Add a task'],
  ['↑ ↓ or J K', 'Move through the list'],
  ['X or Space', 'Complete'],
  ['Enter', 'Open'],
  ['T / M', 'Move to today / tomorrow'],
  ['D', 'Pick a date'],
  ['⌥ ↑ ↓', 'Reorder'],
  ['Delete', 'Delete (with undo)'],
  ['1 – 5', 'Switch view'],
  ['⌘ K', 'Search apps and tasks'],
  ['Esc', 'Close the open task'],
]

export default function Shortcuts({ onClose }: { onClose: () => void }) {
  const { dark } = useIvenDarkMode()
  return (
    <Dialog.Root open onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40" />
        <Dialog.Content
          data-iven-theme={dark ? 'dark' : 'light'}
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[91] w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 font-ui"
          style={{ background: 'var(--iven-raised)', color: 'var(--iven-text)' }}
        >
          <Dialog.Title className="mb-3 text-[19px] font-semibold">Keyboard shortcuts</Dialog.Title>
          <dl className="m-0">
            {KEYS.map(([key, what]) => (
              <div key={key} className="flex justify-between gap-4 py-1.5 text-[15px]">
                <dt style={{ color: 'var(--iven-soft)' }}>{what}</dt>
                <dd className="m-0 font-medium">{key}</dd>
              </div>
            ))}
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
