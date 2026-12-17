// Lets any component open the command center, which lives once in the shell.
export type CommandMode = 'add' | 'search'

const EVENT = 'iven:command'

export function openCommand(mode: CommandMode) {
  window.dispatchEvent(new CustomEvent<CommandMode>(EVENT, { detail: mode }))
}

export function onCommand(handler: (mode: CommandMode) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<CommandMode>).detail)
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
