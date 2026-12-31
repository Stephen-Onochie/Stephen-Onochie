'use client'

import { useRef, useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { readTransactions, type ParsedImport } from '@/lib/finance/csv'
import { Money, button, card, messageOf, post, primary, secondary, soft } from './ui'

const BATCH = 400

export default function ImportTab({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<ParsedImport | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  function read(source: string, outIsPositive?: boolean) {
    setMessage(null)
    try {
      const result = readTransactions(source, outIsPositive)
      if (!result.rows.length) throw new Error('That file has no transactions in it.')
      setText(source)
      setParsed(result)
    } catch (e) {
      setParsed(null)
      setMessage(messageOf(e))
    }
  }

  async function run() {
    if (!parsed) return
    setMessage(null)
    let added = 0
    let already = 0
    try {
      for (let i = 0; i < parsed.rows.length; i += BATCH) {
        setProgress(i)
        const r = await post<{ added: number; already: number }>('/api/finance/import', { rows: parsed.rows.slice(i, i + BATCH) })
        added += r.added
        already += r.already
      }
      setParsed(null)
      setMessage(`Added ${added.toLocaleString()} transactions.${already ? ` ${already.toLocaleString()} were already here.` : ''}`)
    } catch (e) {
      setMessage(`Stopped after adding ${added.toLocaleString()}: ${messageOf(e)} It's safe to import the same file again.`)
    }
    setProgress(null)
    if (added) onDone()
  }

  const totals = parsed && {
    in: parsed.rows.reduce((n, r) => n + (r.amount > 0 ? r.amount : 0), 0),
    out: parsed.rows.reduce((n, r) => n + (r.amount < 0 ? r.amount : 0), 0),
    accounts: new Set(parsed.rows.map(r => `${r.institution}|${r.account}|${r.mask}`)).size,
    first: parsed.rows.reduce((a, r) => (r.date < a ? r.date : a), parsed.rows[0].date),
    last: parsed.rows.reduce((a, r) => (r.date > a ? r.date : a), parsed.rows[0].date),
  }

  return (
    <div className="flex max-w-[680px] flex-col gap-4">
      <div className="p-5" style={card}
        onDragOver={e => e.preventDefault()}
        onDrop={async e => {
          e.preventDefault()
          const f = e.dataTransfer.files[0]
          if (f) read(await f.text())
        }}>
        <h2 className="m-0 text-[18px] font-bold">Import a transaction export</h2>
        <p className="mb-4 mt-1.5 text-[15px] leading-relaxed" style={soft}>
          In Rocket Money on the web, open Transactions and use the export button at the top right. Then choose that CSV here.
          Importing the same file twice won’t create duplicates.
        </p>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Transaction CSV"
          onChange={async e => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) read(await f.text())
          }} />
        <button type="button" className={button} style={parsed ? secondary : primary} disabled={progress !== null} onClick={() => input.current?.click()}>
          <Upload size={16} /> {parsed ? 'Choose another file' : 'Choose CSV'}
        </button>
      </div>

      {parsed && totals && (
        <div className="p-5" style={card}>
          <h2 className="m-0 text-[18px] font-bold">{parsed.rows.length.toLocaleString()} transactions from {totals.accounts} accounts</h2>
          <p className="mb-3 mt-1 text-[14px] tabular-nums" style={soft}>{totals.first} to {totals.last}</p>
          <dl className="m-0 grid grid-cols-2 gap-3 text-[15px]">
            <div><dt style={soft}>Money in</dt><dd className="m-0 text-[20px] font-bold"><Money value={totals.in} /></dd></div>
            <div><dt style={soft}>Money out</dt><dd className="m-0 text-[20px] font-bold"><Money value={totals.out} /></dd></div>
          </dl>
          <ul className="my-4 list-none p-0">
            {parsed.rows.slice(0, 4).map(r => (
              <li key={r.key} className="flex justify-between gap-3 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}>
                <span className="min-w-0 truncate">{r.name}</span><Money value={r.amount} />
              </li>
            ))}
          </ul>
          <p className="mb-4 text-[14px]" style={soft}>
            Paychecks should have a plus sign and purchases shouldn’t.{' '}
            <button type="button" className="min-h-[32px] font-semibold underline" style={{ color: 'var(--iven-text)' }} onClick={() => read(text, !parsed.outIsPositive)}>
              They’re backwards, flip them
            </button>
          </p>
          {parsed.skipped.length > 0 && (
            <p className="mb-4 text-[14px]" style={{ color: 'var(--iven-warn)' }}>
              {parsed.skipped.length} rows can’t be read and will be left out: line {parsed.skipped.slice(0, 5).map(s => `${s.line} (${s.reason})`).join(', ')}{parsed.skipped.length > 5 ? '…' : ''}
            </p>
          )}
          <button type="button" className={button} style={primary} disabled={progress !== null} onClick={run}>
            {progress === null ? 'Import' : <><Loader2 size={16} className="animate-spin" /> {Math.round((progress / parsed.rows.length) * 100)}%</>}
          </button>
        </div>
      )}
      {message && <p role="status" className="m-0 text-[15px]">{message}</p>}
    </div>
  )
}
