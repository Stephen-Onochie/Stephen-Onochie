'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Download, Undo2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fetchProfile, saveProfile } from '@/lib/internship/supabase'
import { missingFromAboutMe, parseAboutMe } from '@/lib/internship/about-me'
import { formatDateTime } from '@/lib/internship/dates'
import type { InternshipProfile } from '@/types/internship'
import { Button, TextArea } from './ui'

const STARTER = `# About me

## Header
- Name: 
- Contact: 

## Education
- School: 
- Place: 
- Degree: 
- Graduation: 
- Coursework: 

## Skills
- Languages: 

## Experience
### Company
- Role: 
- Place: 
- Dates: 
- What you did and what came of it

## Projects

## Leadership

## Notes (never used on a resume)
`

export default function AboutMeView() {
  const [profile, setProfile] = useState<InternshipProfile | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle')
  const [error, setError] = useState('')
  const supabase = useMemo(() => createClient(), [])

  useEffect(() => {
    fetchProfile(supabase)
      .then(p => {
        setProfile(p)
        setText(p?.content || STARTER)
      })
      .catch(e => setError(e.message))
  }, [supabase])

  const dirty = text !== null && text !== (profile?.content || STARTER)
  const about = useMemo(() => parseAboutMe(text ?? ''), [text])
  const missing = missingFromAboutMe(about)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save(content: string) {
    setState('saving')
    try {
      const saved = await saveProfile(supabase, content, profile?.content || null)
      setProfile(saved)
      setText(saved.content)
      setState('idle')
      setError('')
    } catch {
      setState('error')
      setError("That didn't save. Your text is still here, so try again.")
    }
  }

  // Leaving the tab unmounts this view, so an unsaved edit is saved on the way out.
  const pending = useRef<{ dirty: boolean; text: string; previous: string | null }>({ dirty: false, text: '', previous: null })
  pending.current = { dirty, text: text ?? '', previous: profile?.content || null }
  useEffect(
    () => () => {
      if (pending.current.dirty) saveProfile(supabase, pending.current.text, pending.current.previous).catch(() => {})
    },
    [supabase]
  )

  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text ?? ''], { type: 'text/markdown' }))
    link.download = 'About Me.md'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  if (text === null) return error ? <p style={{ color: '#A8743B' }}>{error}</p> : <div className="iven-indeterminate-track" />

  return (
    <div className="flex flex-col gap-4 max-w-[900px]">
      <p className="text-[14px] leading-relaxed" style={{ color: 'var(--iven-soft)' }}>
        Tailored resumes are written only from this page. If something isn&apos;t here, it won&apos;t be claimed, so add every
        project, job, skill and number you can back up. Anything under a Notes heading stays off resumes.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="tablist">
          {(['edit', 'preview'] as const).map(m => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className="text-[13px] font-semibold rounded-lg px-3 py-1.5"
              style={{
                color: mode === m ? 'var(--iven-text)' : 'var(--iven-muted)',
                background: mode === m ? 'var(--iven-surface)' : 'transparent',
                border: `1px solid ${mode === m ? 'var(--iven-border)' : 'transparent'}`,
              }}
            >
              {m === 'edit' ? 'Edit' : 'Preview'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={download}>
            <span className="flex items-center gap-1.5"><Download size={12} /> .md file</span>
          </Button>
          {profile?.previous_content && (
            <Button variant="ghost" onClick={() => save(profile.previous_content!)} disabled={state === 'saving'}>
              <span className="flex items-center gap-1.5"><Undo2 size={12} /> Last version</span>
            </Button>
          )}
          <Button onClick={() => save(text)} disabled={!dirty || state === 'saving'}>
            {state === 'saving' ? 'Saving…' : dirty ? 'Save' : 'Saved'}
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="text-[13px]" style={{ color: '#A8743B' }}>{error}</p>}

      {mode === 'edit' ? (
        <TextArea
          aria-label="About Me, in Markdown"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if ((e.metaKey || e.ctrlKey) && e.key === 's') {
              e.preventDefault()
              if (dirty) save(text)
            }
          }}
          spellCheck
          style={{ minHeight: '60vh', fontSize: 14, lineHeight: 1.6 }}
        />
      ) : (
        <div className="cn-md rounded-2xl p-6" style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)' }}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
        </div>
      )}

      <p className="text-[12px] tabular-nums" style={{ color: missing.length ? '#A8743B' : 'var(--iven-muted)' }}>
        {missing.length
          ? `Still needed before a resume can be made: ${missing.join(', ')}.`
          : `Ready for resumes: ${about.entries.length} entries, ${about.skills.reduce((n, g) => n + g.items.length, 0)} skills, ${about.coursework.length} courses.`}
        {profile && ` Last saved ${formatDateTime(profile.updated_at)}.`}
      </p>
    </div>
  )
}
