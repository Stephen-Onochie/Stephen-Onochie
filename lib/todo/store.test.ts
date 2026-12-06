import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_PINS, TodoStore } from '@/lib/todo/store'
import type { Todo } from '@/types/todo'

// A stand-in Supabase client: records every call and answers from `db`.
type Op = { method: string; args: unknown[] }
const calls: { table: string; ops: Op[] }[] = []
const rpcs: { fn: string; args: Record<string, unknown> }[] = []
let db: Record<string, unknown[]> = {}
let failWrites = false
let rpcResult: unknown = null
vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })

function answer(table: string, ops: Op[]) {
  const has = (m: string) => ops.some(o => o.method === m)
  const write = has('insert') || has('update') || has('delete')
  if (write && failWrites) return { data: null, error: new Error('offline') }
  if (has('insert')) {
    const row = { created_at: new Date().toISOString(), ...(ops.find(o => o.method === 'insert')!.args[0] as object) }
    return { data: has('single') ? row : [row], error: null }
  }
  if (write) return { data: null, error: null }
  let rows = db[table] ?? []
  if (table === 'todos') {
    const completed = ops.find(o => o.method === 'eq' && o.args[0] === 'completed')?.args[1]
    rows = (rows as Todo[]).filter(r => r.completed === completed)
  }
  return { data: rows, error: null }
}

function query(table: string) {
  const ops: Op[] = []
  calls.push({ table, ops })
  const q: Record<string, unknown> = {}
  for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'is', 'gte', 'lt', 'order', 'limit', 'range', 'single', 'maybeSingle']) {
    q[method] = (...args: unknown[]) => {
      ops.push({ method, args })
      return q
    }
  }
  q.then = (ok: (v: unknown) => unknown, err: (e: unknown) => unknown) =>
    Promise.resolve(answer(table, ops)).then(ok, err)
  return q
}

const channel = { on: () => channel, subscribe: () => channel }
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
    from: query,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcs.push({ fn, args })
      return failWrites ? { data: null, error: new Error('offline') } : { data: rpcResult, error: null }
    },
    channel: () => channel,
    removeChannel: async () => {},
  }),
}))


function todo(over: Partial<Todo>): Todo {
  return {
    id: 'x', user_id: 'u', list_id: null, title: 'x', notes: null, due_at: null, completed: false,
    completed_at: null, priority: 0, pinned: false, position: 1, parent_task_id: null, recurrence_id: null,
    source: 'manual', triage_suggestion: null, created_at: '2026-12-01T10:00:00.000Z', ...over,
  }
}
const writes = (table: string, method: string) =>
  calls.filter(c => c.table === table && c.ops.some(o => o.method === method))

async function ready(seed: Record<string, unknown[]> = {}) {
  db = seed
  const store = new TodoStore()
  store.subscribe(() => {})
  await vi.waitFor(() => expect(store.getSnapshot().loading).toBe(false))
  await new Promise(r => setTimeout(r, 0))
  calls.length = 0
  return store
}

beforeEach(() => {
  calls.length = 0
  rpcs.length = 0
  failWrites = false
  rpcResult = null
  vi.useRealTimers()
})

describe('TodoStore', () => {
  it('shows a new task at the top before the insert returns, with the id it saves under', async () => {
    const store = await ready({ todos: [todo({ id: 'a', position: 3 })] })
    const pending = store.addTask({ title: '  write tests ' })
    const [first] = store.getSnapshot().todos
    expect(first).toMatchObject({ title: 'write tests', position: 2 })
    const id = await pending
    expect(id).toBe(first.id)
    expect(writes('todos', 'insert')[0].ops[0].args[0]).toMatchObject({ id, title: 'write tests', position: 2 })
    expect(store.getSnapshot().todos.filter(t => t.id === id)).toHaveLength(1)
  })

  it('completes a repeating task through complete_task and shows the next occurrence', async () => {
    const task = todo({ id: 'h', recurrence_id: 'r', due_at: '2026-12-02T14:00:00.000Z' })
    const store = await ready({
      todos: [task],
      recurrences: [{ id: 'r', rrule: 'FREQ=DAILY', active: true, regenerate_on_complete: true }],
      task_tags: [{ task_id: 'h', tag_id: 'g' }],
    })
    rpcResult = {
      task: { ...task, completed: true, completed_at: '2026-12-02T15:00:00.000Z' },
      clone: todo({ id: 'h2', recurrence_id: 'r' }),
      completed_parent_id: null,
    }
    await store.toggle('h')
    expect(rpcs).toHaveLength(1)
    expect(rpcs[0].fn).toBe('complete_task')
    expect(new Date(rpcs[0].args.p_next_due as string).getTime()).toBeGreaterThan(Date.now())
    const s = store.getSnapshot()
    expect(s.todos.find(t => t.id === 'h')?.completed).toBe(true)
    expect(s.todos.some(t => t.id === 'h2')).toBe(true)
    expect(s.taskTagMap.h2).toEqual(['g'])
  })

  it('reopening removes the occurrence the completion spawned', async () => {
    const store = await ready({
      todos: [todo({ id: 'h', completed: true, completed_at: new Date().toISOString() }), todo({ id: 'h2' })],
    })
    rpcResult = { task: todo({ id: 'h' }), removed_clone_id: 'h2' }
    await store.toggle('h')
    expect(rpcs[0].fn).toBe('uncomplete_task')
    expect(store.getSnapshot().todos.map(t => t.id)).toEqual(['h'])
  })

  it('reports a failed write and resyncs instead of keeping the optimistic state', async () => {
    const store = await ready({ todos: [todo({ id: 'a', title: 'before' })] })
    failWrites = true
    await store.updateTask('a', { title: 'after' })
    const s = store.getSnapshot()
    expect(s.notice).toMatchObject({ kind: 'error' })
    expect(s.todos.find(t => t.id === 'a')?.title).toBe('before')
  })

  it('holds a delete for the undo window, and undo sends nothing', async () => {
    const store = await ready({ todos: [todo({ id: 'a' }), todo({ id: 'kid', parent_task_id: 'a' })] })
    vi.useFakeTimers()
    store.removeTask('a')
    expect(store.getSnapshot().todos).toEqual([])
    store.getSnapshot().notice!.onAction!()
    expect(store.getSnapshot().todos.map(t => t.id).sort()).toEqual(['a', 'kid'])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(writes('todos', 'delete')).toHaveLength(0)

    store.removeTask('a')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(writes('todos', 'delete')).toHaveLength(1)
    expect(store.getSnapshot().todos).toEqual([])
  })

  it('caps Focus', async () => {
    const pinned = Array.from({ length: MAX_PINS }, (_, i) => todo({ id: `p${i}`, pinned: true }))
    const store = await ready({ todos: [...pinned, todo({ id: 'a' })] })
    expect(store.togglePin('a')).toBe(false)
    expect(store.togglePin('p0')).toBe(true)
    expect(store.togglePin('a')).toBe(true)
  })

  it('moves a deleted project\'s tasks to the Inbox', async () => {
    const store = await ready({
      todo_lists: [{ id: 'L', name: 'School', emoji: '🎓', sort_order: 0 }],
      todos: [todo({ id: 'a', list_id: 'L' })],
    })
    await store.deleteList('L')
    expect(store.getSnapshot().lists).toEqual([])
    expect(store.getSnapshot().todos[0].list_id).toBeNull()
    expect(writes('todo_lists', 'delete')).toHaveLength(1)
  })
})
