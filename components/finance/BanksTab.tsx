'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { FinanceConnection } from '@/types/finance'
import { button, card, messageOf, post, primary, secondary, soft } from './ui'

interface PlaidHandler { open: () => void; destroy: () => void }
interface PlaidLink {
  create: (o: {
    token: string
    onSuccess: (token: string | null, meta: { institution: { name: string; institution_id: string } | null }) => void
    onExit: (error: { display_message?: string | null; error_message?: string } | null) => void
  }) => PlaidHandler
}
declare global {
  interface Window { Plaid?: PlaidLink }
}

const SLOTS = 10
const SCRIPT = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'

function loadPlaid(): Promise<PlaidLink> {
  return new Promise((resolve, reject) => {
    if (window.Plaid) return resolve(window.Plaid)
    const s = document.createElement('script')
    s.src = SCRIPT
    s.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error('Plaid didn’t start. Refresh and try again.')))
    s.onerror = () => {
      s.remove()
      reject(new Error('Plaid’s window was blocked. Refresh this page, and turn off any ad blocker for it.'))
    }
    document.head.append(s)
  })
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const ago = (iso: string | null) => {
  if (!iso) return 'Not synced yet'
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  return min < 2 ? 'Synced just now' : min < 60 ? `Synced ${min} minutes ago` : min < 2880 ? `Synced ${Math.round(min / 60)} hours ago` : `Synced ${Math.round(min / 1440)} days ago`
}

interface Synced { added: number; matched: number; complete: boolean; error?: string }

export default function BanksTab({ connections, onChanged }: { connections: FinanceConnection[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [ending, setEnding] = useState<string | null>(null)
  const live = connections.filter(c => c.status !== 'removed')
  const full = connections.length >= SLOTS

  // Plaid gathers a new bank's history in the background, so ask a few times.
  async function settle(id: string, name: string, first: Synced) {
    let { added, matched, complete, error } = first
    onChanged()
    for (let i = 0; !complete && !error && i < 8; i++) {
      setBusy(`${name} is connected. Getting its history…`)
      await wait(8000)
      const { results: [r] } = await post<{ results: Synced[] }>('/api/finance/plaid/sync', { connection: id })
      added += r.added
      matched += r.matched
      complete = r.complete
      error = r.error
    }
    setBusy(null)
    setMessage(error ? `${name}: ${error}` : `${name} is up to date. ${added.toLocaleString()} new, ${matched.toLocaleString()} matched to what you had.${complete ? '' : ' More history will arrive on its own.'}`)
    onChanged()
  }

  async function open(what: { kind: 'bank' | 'investment' } | { connection: string; name: string }) {
    setMessage(null)
    setBusy('Opening Plaid…')
    try {
      const [link, { link_token }] = await Promise.all([loadPlaid(), post<{ link_token: string }>('/api/finance/plaid/link', 'kind' in what ? { kind: what.kind } : { connection: what.connection })])
      const handler = link.create({
        token: link_token,
        onSuccess: async (public_token, meta) => {
          try {
            if ('connection' in what) {
              setBusy(`Syncing ${what.name}…`)
              const { results: [r] } = await post<{ results: Synced[] }>('/api/finance/plaid/sync', { connection: what.connection })
              await settle(what.connection, what.name, r)
            } else {
              const name = meta.institution?.name ?? 'Your bank'
              setBusy(`Connecting ${name}…`)
              const r = await post<Synced & { id: string }>('/api/finance/plaid/exchange', { public_token, kind: what.kind, institution: name, institution_id: meta.institution?.institution_id ?? '' })
              await settle(r.id, name, r)
            }
          } catch (e) {
            setBusy(null)
            setMessage(messageOf(e))
            onChanged()
          }
          handler.destroy()
        },
        onExit: error => {
          setBusy(null)
          if (error) setMessage(error.display_message || error.error_message || 'Plaid closed before finishing.')
          handler.destroy()
        },
      })
      handler.open()
    } catch (e) {
      setBusy(null)
      setMessage(messageOf(e))
    }
  }

  async function run(label: string, work: () => Promise<string | null>) {
    setMessage(null)
    setBusy(label)
    try {
      setMessage(await work())
    } catch (e) {
      setMessage(messageOf(e))
    }
    setBusy(null)
    onChanged()
  }

  return (
    <div className="flex max-w-[760px] flex-col gap-4">
      <section className="p-5" style={card}>
        <h2 className="m-0 text-[18px] font-bold">Connect a bank</h2>
        <p className="mb-4 mt-1.5 text-[15px] leading-relaxed" style={soft}>
          You sign in at the bank through Plaid. This app gets a read-only key: it can see balances and transactions but can’t move money. A laptop works best, since some banks open their own window.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} style={primary} disabled={!!busy || full} onClick={() => open({ kind: 'bank' })}>Bank or card</button>
          <button type="button" className={button} style={secondary} disabled={!!busy || full} onClick={() => open({ kind: 'investment' })}>Investments</button>
        </div>
        <p className="mb-0 mt-3 text-[14px]" style={connections.length >= SLOTS - 1 ? { color: 'var(--iven-warn)' } : soft}>
          {connections.length} of {SLOTS} connections used. Disconnecting doesn’t give one back. At each bank, pick every account you want the first time.
        </p>
      </section>
      {busy && <p role="status" className="m-0 flex items-center gap-2 text-[15px]"><Loader2 size={16} className="animate-spin" /> {busy}</p>}
      {message && <p role="status" className="m-0 text-[15px]">{message}</p>}
      {live.length > 0 && (
        <section className="p-5" style={card}>
          <div className="mb-2 flex items-center justify-between gap-3"><h2 className="m-0 text-[18px] font-bold">Connected</h2>
            <button type="button" className={button} style={secondary} disabled={!!busy} onClick={() => run('Syncing…', async () => {
              const { results } = await post<{ results: Synced[] }>('/api/finance/plaid/sync')
              const failed = results.filter(r => r.error).length
              const added = results.reduce((n, r) => n + r.added, 0)
              return `${added ? `${added.toLocaleString()} new transactions.` : 'Nothing new.'}${failed ? ` ${failed} couldn’t sync.` : ''}`
            })}>Sync now</button></div>
          <ul className="m-0 list-none p-0">{live.map(c => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3" style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <span className="min-w-0"><span className="block text-[15px] font-semibold">{c.institution}</span>
                <span className="block text-[14px]" style={c.status === 'ok' ? soft : { color: 'var(--iven-late)' }}>{c.status === 'reconnect' ? 'The bank wants you to sign in again' : c.status === 'error' ? `Couldn’t sync: ${c.error}` : ago(c.last_synced)}</span></span>
              <span className="flex gap-2">
                {c.status === 'reconnect' && <button type="button" className={button} style={primary} disabled={!!busy} onClick={() => open({ connection: c.id, name: c.institution })}>Sign in again</button>}
                {ending === c.id ? (
                  <><button type="button" className={button} style={{ ...secondary, color: 'var(--iven-late)' }} disabled={!!busy} onClick={() => run('Disconnecting…', async () => {
                    await post('/api/finance/plaid/disconnect', { connection: c.id })
                    setEnding(null)
                    return `${c.institution} is disconnected. Its history stays.`
                  })}>Yes, disconnect</button><button type="button" className={button} style={secondary} onClick={() => setEnding(null)}>Keep</button></>
                ) : <button type="button" className={button} style={secondary} disabled={!!busy} onClick={() => setEnding(c.id)}>Disconnect</button>}
              </span>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}
