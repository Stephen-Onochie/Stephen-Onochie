'use client'

import { useCallback, useEffect, useState } from 'react'
import { easternDateStr } from '@/lib/dates'
import { buildTimeLabel } from '@/lib/internship/project-ideas'
import type { Application, ProjectIdea } from '@/types/internship'
import { Button, Field, Pill, TextArea, TextInput } from './ui'

const WARN = '#A8743B'

async function call(init?: RequestInit): Promise<ProjectIdea[]> {
  const res = await fetch('/api/internship/project-ideas', init)
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new Error(data?.error ?? "That didn't load. Try again.")
  return data.ideas
}

function useIdeas(reloadKey = '') {
  const [ideas, setIdeas] = useState<ProjectIdea[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    call().then(i => live && setIdeas(i)).catch(e => live && setError(e.message))
    return () => {
      live = false
    }
  }, [reloadKey])
  const change = useCallback(async (body: Record<string, unknown>) => {
    setIdeas(await call({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
  }, [])
  return { ideas, error, change }
}

/** The ideas Tailor put on one card. */
export function CardProjectIdeas({ applicationId, reloadKey }: { applicationId: string; reloadKey: string }) {
  const { ideas, change } = useIdeas(reloadKey)
  const mine = (ideas ?? []).filter(i => i.application_ids.includes(applicationId))
  if (!mine.length) return null
  return (
    <section>
      <h3 className="text-[15px] font-bold" style={{ color: 'var(--iven-text)' }}>Project ideas</h3>
      <p className="text-[13px] mb-1" style={{ color: 'var(--iven-soft)' }}>
        Build one to show skills this posting wants. It goes on your resumes once you add it here.
      </p>
      <ul>{mine.map(i => <Idea key={i.id} idea={i} change={change} />)}</ul>
    </section>
  )
}

export default function ProjectIdeasView({ applications }: { applications: Application[] }) {
  const { ideas, error, change } = useIdeas()
  if (error) return <p style={{ color: WARN }}>{error}</p>
  if (!ideas) return <div className="iven-indeterminate-track" />
  const open = ideas.filter(i => i.status !== 'done').sort(
    (a, b) => Number(b.status === 'building') - Number(a.status === 'building') || b.helps - a.helps || a.build_days - b.build_days
  )
  const done = ideas.filter(i => i.status === 'done')
  const names = new Map(applications.map(a => [a.id, a.company]))
  return (
    <div className="flex flex-col gap-8 max-w-[760px]">
      <section>
        <h2 className="text-[18px] font-bold" style={{ color: 'var(--iven-text)' }}>To build</h2>
        <p className="text-[13px] mb-2" style={{ color: 'var(--iven-soft)' }}>
          {open.length
            ? 'The ones that would help the most open postings are first.'
            : 'Nothing yet. Press Tailor on a card, and when a posting wants skills you don’t have, three ideas show up here and on the card.'}
        </p>
        <ul>{open.map(i => <Idea key={i.id} idea={i} change={change} companies={i.application_ids.flatMap(id => names.get(id) ?? [])} />)}</ul>
      </section>
      {done.length > 0 && (
        <section>
          <h2 className="text-[18px] font-bold" style={{ color: 'var(--iven-text)' }}>Built</h2>
          <ul>{done.map(i => <Idea key={i.id} idea={i} change={change} />)}</ul>
        </section>
      )}
    </div>
  )
}

function Idea({
  idea,
  change,
  companies,
}: {
  idea: ProjectIdea
  change: (body: Record<string, unknown>) => Promise<void>
  companies?: string[]
}) {
  const [finishing, setFinishing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(body: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      await change({ id: idea.id, ...body })
      setFinishing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-4 flex flex-col gap-2" style={{ borderTop: '1px solid var(--iven-hair)' }}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-semibold" style={{ color: 'var(--iven-text)' }}>{idea.title}</span>
        <span className="text-[13px] tabular-nums" style={{ color: 'var(--iven-soft)' }}>
          {idea.status === 'done' ? 'In About Me' : `${buildTimeLabel(idea.build_days)} to build`}
          {idea.status === 'building' && ', building now'}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">{idea.skills.map(s => <Pill key={s}>{s}</Pill>)}</div>
      {idea.status === 'done' ? (
        <p className="text-[13px]" style={{ color: 'var(--iven-soft)' }}>Press Tailor again on a card to put it on that resume.</p>
      ) : (
        <>
          <ul className="list-disc pl-5 text-[13px] leading-relaxed" style={{ color: 'var(--iven-text)' }}>
            {idea.objectives.map(o => <li key={o}>{o}</li>)}
          </ul>
          {companies && (
            <p className="text-[12px] tabular-nums" style={{ color: 'var(--iven-muted)' }}>
              {idea.helps > 0 && `Fits ${idea.helps} open posting${idea.helps === 1 ? '' : 's'} read so far. `}
              {companies.length > 0 && `Suggested for ${Array.from(new Set(companies)).join(', ')}.`}
            </p>
          )}
          {!finishing && (
            <div className="flex flex-wrap gap-2">
              {idea.status === 'idea' && <Button disabled={busy} onClick={() => run({ status: 'building' })}>Start building</Button>}
              <Button variant={idea.status === 'building' ? 'primary' : 'ghost'} disabled={busy} onClick={() => setFinishing(true)}>I built this</Button>
              <Button variant="ghost" disabled={busy} onClick={() => run({ status: 'dismissed' })}>Remove</Button>
            </div>
          )}
          {finishing && <FinishForm idea={idea} busy={busy} onSave={run} onCancel={() => setFinishing(false)} />}
        </>
      )}
      {error && <p role="alert" className="text-[13px]" style={{ color: WARN }}>{error}</p>}
    </li>
  )
}

function FinishForm({
  idea,
  busy,
  onSave,
  onCancel,
}: {
  idea: ProjectIdea
  busy: boolean
  onSave: (body: Record<string, unknown>) => void
  onCancel: () => void
}) {
  const month = easternDateStr().slice(0, 7)
  const [name, setName] = useState(idea.title)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState(month)
  const [place, setPlace] = useState('')
  const [skills, setSkills] = useState(idea.skills.join(', '))
  const [facts, setFacts] = useState('')
  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)' }}>
      <Field label="Project name"><TextInput value={name} onChange={e => setName(e.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Started"><TextInput type="month" max={month} value={start} onChange={e => setStart(e.target.value)} /></Field>
        <Field label="Finished"><TextInput type="month" max={month} value={end} onChange={e => setEnd(e.target.value)} /></Field>
        <Field label="Place"><TextInput value={place} placeholder="Avon, IN" onChange={e => setPlace(e.target.value)} /></Field>
      </div>
      <Field label="Skills you used"><TextInput value={skills} onChange={e => setSkills(e.target.value)} /></Field>
      <Field label="What you built and the results you got, one per line">
        <TextArea value={facts} onChange={e => setFacts(e.target.value)} style={{ minHeight: 110 }} />
      </Field>
      <p className="text-[12px]" style={{ color: 'var(--iven-muted)' }}>
        Your targets were: {idea.objectives.join('; ')}. Write the numbers you actually reached, since interviewers ask about them.
      </p>
      <div className="flex gap-2">
        <Button
          disabled={busy || !facts.trim() || !start || !end}
          onClick={() => onSave({ status: 'done', name, start, end, place, skills: skills.split(','), facts: facts.split('\n') })}
        >
          {busy ? 'Adding…' : 'Add to About Me'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
