// One app-wide notice at a time, shown by NoticeToast in the shell. Anything
// client-side can call notify(); it is not tied to React or to one module.

export interface Notice {
  id: number
  kind: 'error' | 'info'
  message: string
  href?: string
  hrefLabel?: string
}

let current: Notice | null = null
let seq = 0
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function set(next: Notice | null) {
  current = next
  listeners.forEach(l => l())
}

export function notify(notice: Omit<Notice, 'id'>, ms = 5000) {
  if (timer) clearTimeout(timer)
  const id = ++seq
  set({ ...notice, id })
  timer = setTimeout(() => {
    if (current?.id === id) set(null)
  }, ms)
}

export function dismissNotice() {
  if (timer) clearTimeout(timer)
  set(null)
}

export const subscribeNotices = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const getNotice = () => current
