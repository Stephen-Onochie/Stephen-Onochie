'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Play, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { HomeDevice } from '@/lib/dorm/home'

interface State {
  connected: boolean
  devices: HomeDevice[]
}

async function request(method: 'GET' | 'PUT' | 'POST', body?: unknown) {
  const r = await fetch('/api/dorm/home', {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await r.json()
  if (!r.ok) throw new Error(json.error ?? `Error ${r.status}`)
  return json
}

// The real room, through Home Assistant: devices toggle, scenes and scripts run.
export default function SmartHome({ night }: { night: boolean }) {
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')

  const run = useCallback(async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }, [])
  const load = useCallback(() => run('load', async () => setState(await request('GET'))), [run])
  useEffect(() => {
    void load()
  }, [load])

  const connect = () =>
    run('connect', async () => {
      setState(await request('PUT', { url, token }))
      setToken('')
      setEditing(false)
    })

  const press = (d: HomeDevice) =>
    run(d.id, async () => {
      await request('POST', { id: d.id })
      const flip = (on: boolean) =>
        setState(s => s && { ...s, devices: s.devices.map(x => (x.id === d.id ? { ...x, on } : x)) })
      if (d.kind !== 'scene' && d.kind !== 'script') flip(!d.on)
      // A scene changes other devices; give them a moment to report back.
      else setTimeout(() => void request('GET').then(setState, () => {}), 1200)
    })

  const line = night ? 'border-[#4A3D2A]' : 'border-grid'
  const text = night ? 'text-[#F5F0E8]' : 'text-textPrimary'
  const field = cn('h-11 w-full rounded-lg border bg-transparent px-3 font-ui text-[16px] outline-none focus:border-gold', line, text)
  const showForm = editing || state?.connected === false

  return (
    <section
      aria-label="Smart home"
      className={cn('mt-3.5 rounded-2xl border p-5 font-ui', night ? 'border-[#4A3D2A] bg-[#221A12]' : 'border-grid bg-surface', text)}
    >
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[16px] font-semibold">Smart home</h2>
        {state?.connected && (
          <button onClick={() => void load()} aria-label="Refresh devices" className="flex h-11 w-11 items-center justify-center">
            <RefreshCw size={16} className={busy === 'load' ? 'animate-spin' : undefined} />
          </button>
        )}
      </div>

      {!state && !error && <p className="text-[14px] opacity-75">Checking the room…</p>}

      {state?.connected && !editing && (
        <ul className="m-0 list-none p-0">
          {state.devices.map(d => {
            const runs = d.kind === 'scene' || d.kind === 'script'
            return (
              <li key={d.id} className={cn('flex min-h-12 items-center justify-between gap-3 border-b', line)}>
                <span className="min-w-0 truncate text-[15px]">{d.name}</span>
                <button
                  onClick={() => void press(d)}
                  disabled={busy === d.id}
                  role={runs ? undefined : 'switch'}
                  aria-checked={runs ? undefined : d.on}
                  aria-label={runs ? `Run ${d.name}` : d.name}
                  className="flex h-11 min-w-11 flex-shrink-0 items-center justify-center disabled:opacity-50"
                >
                  {busy === d.id ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : runs ? (
                    <Play size={18} />
                  ) : (
                    <span className={cn('relative block h-[22px] w-10 rounded-full border', d.on ? 'border-gold bg-gold' : line)}>
                      <span className={cn('absolute left-0.5 top-0.5 block h-4 w-4 rounded-full transition-transform', d.on ? 'translate-x-[18px] bg-beige' : 'bg-grid')} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
          {state.devices.length === 0 && <li className="py-3 text-[14px]">Connected, but Home Assistant has no lights, switches or scenes yet.</li>}
        </ul>
      )}

      {showForm && (
        <form
          className="mt-2 flex flex-col gap-3"
          onSubmit={e => {
            e.preventDefault()
            void connect()
          }}
        >
          <p className="text-[14px] leading-relaxed opacity-80">
            Connect Home Assistant to control the real room. Use its public https address, and a token from your Home Assistant
            profile under Security → Long-lived access tokens.
          </p>
          <label className="flex flex-col gap-1 text-[14px]">
            Address
            <input type="url" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://….ui.nabu.casa" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-[14px]">
            Token
            <input type="password" required autoComplete="off" value={token} onChange={e => setToken(e.target.value)} className={field} />
          </label>
          <button type="submit" disabled={busy === 'connect'} className="min-h-11 rounded-lg bg-gold px-4 text-[15px] font-semibold text-textPrimary disabled:opacity-60">
            {busy === 'connect' ? 'Connecting…' : 'Connect'}
          </button>
        </form>
      )}

      {error && <p role="alert" className="mt-3 text-[14px]" style={{ color: 'var(--iven-late)' }}>{error}</p>}
      {((state?.connected && !editing) || (!state && error)) && (
        <button onClick={() => setEditing(true)} className="mt-2 min-h-11 text-[14px] underline underline-offset-4">
          Change connection
        </button>
      )}
    </section>
  )
}
