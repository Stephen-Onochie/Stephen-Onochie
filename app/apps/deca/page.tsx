'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { todayEastern } from '@/lib/dates'
import {
  AlertTriangle, ArrowRight, Check, Circle, Diamond, ExternalLink, Flame, Loader2,
  Play, RotateCcw, Square, Triangle, X,
} from 'lucide-react'
import { QUESTIONS, QUESTION_BY_ID } from '@/lib/deca/questions'
import {
  QUESTION_MS, SESSION_MS, accuracy, buildDeck, byArea, daysUntil, outstandingMisses, pointsFor,
} from '@/lib/deca/quiz'
import {
  CHECKED_ON, COMPETITION_LINKS, EVENTS, ICDC, NEWS_TOPICS, PREP_DEADLINE, PREP_PLAN, SCDC,
} from '@/lib/deca/events'
import type { DecaAnswer, DecaAttempt, DecaHeadline, DecaMode, DeckCard } from '@/types/deca'

type Tab = 'practice' | 'review' | 'events' | 'news'
type Phase = 'lobby' | 'question' | 'feedback' | 'done'

const MODULE_INDEX = 18
const TILES = [
  { bg: '#e21b3c', Icon: Triangle },
  { bg: '#1368ce', Icon: Diamond },
  { bg: '#d89e00', Icon: Circle },
  { bg: '#26890c', Icon: Square },
]

const card: React.CSSProperties = {
  background: 'var(--iven-surface)',
  border: '1px solid var(--iven-grid)',
  borderRadius: 14,
}
const eyebrow: React.CSSProperties = { color: 'var(--iven-muted)', letterSpacing: '2px' }

function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function longDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  })
}

function whenLabel(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  })
}

export default function DecaPage() {
  const supabase = useMemo(() => createClient(), [])
  const [tab, setTab] = useState<Tab>('practice')
  const [userId, setUserId] = useState<string | null>(null)
  const [attempts, setAttempts] = useState<DecaAttempt[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setUserId(user.id)
    const { data, error } = await supabase
      .from('deca_quiz_attempts')
      .select('id, started_at, finished_at, mode, score, answered, correct, answers')
      .eq('user_id', user.id)
      .order('finished_at', { ascending: false })
      .limit(200)
    if (error) setLoadError(error.message)
    else {
      setLoadError(null)
      setAttempts((data ?? []) as DecaAttempt[])
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => { load() }, [load])

  const misses = useMemo(() => outstandingMisses(attempts).filter(id => QUESTION_BY_ID[id]), [attempts])
  const playing = useRef(false)

  const tabs: { id: Tab; label: string }[] = [
    { id: 'practice', label: 'Practice' },
    { id: 'review', label: 'Review' },
    { id: 'events', label: 'My events' },
    { id: 'news', label: 'News' },
  ]

  return (
    <div className="flex flex-col min-h-full px-4 py-5 sm:p-8">
      <div className="mb-5 sm:mb-6">
        <div className="font-mono text-[10px] font-semibold tracking-[3px] uppercase mb-2" style={{ color: 'var(--iven-accent)' }}>
          MODULE {String(MODULE_INDEX).padStart(2, '0')}
        </div>
        <div className="flex items-center gap-4">
          <h1 className="font-playfair font-bold text-[26px] sm:text-[32px] m-0" style={{ color: 'var(--iven-text)' }}>
            DECA
          </h1>
          <div className="flex-1 h-px" style={{ background: 'var(--iven-grid)' }} />
          <Countdown />
        </div>
      </div>

      <div className="flex gap-1 mb-5 overflow-x-auto -mx-1 px-1" role="tablist">
        {tabs.map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              if (playing.current && t.id !== 'practice' && !confirm('Leave this session? It will not be saved.')) return
              setTab(t.id)
            }}
            className="h-10 px-4 rounded-full font-inter text-sm font-semibold whitespace-nowrap shrink-0"
            style={tab === t.id
              ? { background: 'var(--iven-text)', color: 'var(--iven-bg)' }
              : { background: 'var(--iven-surface)', color: 'var(--iven-muted)', border: '1px solid var(--iven-grid)' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loadError && (
        <div className="mb-4 px-4 py-3 font-inter text-sm" style={{ ...card, color: '#d9534f' }}>
          Couldn&apos;t load your history: {loadError}
        </div>
      )}

      {tab === 'practice' && (
        <Practice
          supabase={supabase}
          userId={userId}
          attempts={attempts}
          misses={misses}
          loading={loading}
          playingRef={playing}
          onSaved={attempt => setAttempts(prev => [attempt, ...prev])}
        />
      )}
      {tab === 'review' && <Review attempts={attempts} misses={misses} loading={loading} />}
      {tab === 'events' && <Events />}
      {tab === 'news' && <News />}
    </div>
  )
}

function Countdown() {
  const today = todayEastern()
  const prep = daysUntil(PREP_DEADLINE, today)
  if (prep < 0) return null
  return (
    <div className="text-right shrink-0">
      <div className="font-mono text-xl sm:text-2xl font-bold leading-none" style={{ color: 'var(--iven-accent)' }}>{prep}d</div>
      <div className="font-mono text-[9px] uppercase mt-1" style={eyebrow}>to Jan 20</div>
    </div>
  )
}

interface PracticeProps {
  supabase: ReturnType<typeof createClient>
  userId: string | null
  attempts: DecaAttempt[]
  misses: string[]
  loading: boolean
  playingRef: React.MutableRefObject<boolean>
  onSaved: (a: DecaAttempt) => void
}

function Practice({ supabase, userId, attempts, misses, loading, playingRef, onSaved }: PracticeProps) {
  const [phase, setPhase] = useState<Phase>('lobby')
  const [mode, setMode] = useState<DecaMode>('mixed')
  const [deck, setDeck] = useState<DeckCard[]>([])
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<DecaAnswer[]>([])
  const [picked, setPicked] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const startedAt = useRef(0)
  const shownAt = useRef(0)
  const result = useRef<Omit<DecaAttempt, 'id'> | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)

  const current = deck[index]
  const sessionLeft = startedAt.current ? SESSION_MS - (now - startedAt.current) : SESSION_MS
  const questionLeft = phase === 'question' ? QUESTION_MS - (now - shownAt.current) : QUESTION_MS
  const score = answers.reduce((s, a) => s + a.points, 0)
  const streak = (() => {
    let n = 0
    for (let i = answers.length - 1; i >= 0 && answers[i].correct; i--) n++
    return n
  })()

  useEffect(() => {
    playingRef.current = phase === 'question' || phase === 'feedback'
    return () => { playingRef.current = false }
  }, [phase, playingRef])

  useEffect(() => {
    if (phase !== 'question' && phase !== 'feedback') return
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [phase])

  const save = useCallback(async (attempt: Omit<DecaAttempt, 'id'>) => {
    if (!userId) return
    setSaving(true)
    setSaveError(null)
    const { data, error } = await supabase
      .from('deca_quiz_attempts')
      .insert({ ...attempt, user_id: userId })
      .select('id, started_at, finished_at, mode, score, answered, correct, answers')
      .single()
    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }
    onSaved(data as DecaAttempt)
  }, [supabase, userId, onSaved])

  const finish = useCallback((all: DecaAnswer[]) => {
    setPhase('done')
    if (all.length === 0) return
    const attempt = {
      started_at: new Date(startedAt.current).toISOString(),
      finished_at: new Date().toISOString(),
      mode,
      score: all.reduce((s, a) => s + a.points, 0),
      answered: all.length,
      correct: all.filter(a => a.correct).length,
      answers: all,
    }
    result.current = attempt
    save(attempt)
  }, [mode, save])

  const answer = useCallback((choice: number | null) => {
    if (phase !== 'question' || !current) return
    const ms = Math.min(Date.now() - shownAt.current, QUESTION_MS)
    const correct = choice === current.answer
    setPicked(choice)
    setAnswers(prev => [...prev, {
      q: current.id,
      picked: choice === null ? null : current.choices[choice],
      correct,
      ms,
      points: pointsFor(correct, ms),
    }])
    setPhase('feedback')
  }, [phase, current])

  useEffect(() => {
    if (phase === 'feedback') feedbackRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [phase])

  useEffect(() => {
    if (phase === 'question' && questionLeft <= 0) answer(null)
  }, [phase, questionLeft, answer])

  const next = useCallback(() => {
    const outOfTime = Date.now() - startedAt.current >= SESSION_MS
    if (outOfTime || index + 1 >= deck.length) {
      finish(answers)
      return
    }
    setIndex(i => i + 1)
    setPicked(null)
    shownAt.current = Date.now()
    setNow(Date.now())
    setPhase('question')
  }, [index, deck.length, answers, finish])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (phase === 'question' && ['1', '2', '3', '4'].includes(e.key)) answer(Number(e.key) - 1)
      else if (phase === 'feedback' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, answer, next])

  function start(m: DecaMode) {
    const seen = new Set(attempts.flatMap(a => a.answers.map(x => x.q)))
    const d = buildDeck(QUESTIONS, { misses, seen, onlyMisses: m === 'misses' })
    if (d.length === 0) return
    setMode(m)
    setDeck(d)
    setIndex(0)
    setAnswers([])
    setPicked(null)
    setSaveError(null)
    result.current = null
    startedAt.current = Date.now()
    shownAt.current = Date.now()
    setNow(Date.now())
    setPhase('question')
  }

  if (phase === 'lobby') {
    return <Lobby attempts={attempts} misses={misses} loading={loading} onStart={start} />
  }

  if (phase === 'done') {
    return (
      <Results
        answers={answers}
        saving={saving}
        saveError={saveError}
        onRetrySave={() => result.current && save(result.current)}
        onAgain={() => setPhase('lobby')}
      />
    )
  }

  if (!current) return null
  const lastAnswer = phase === 'feedback' ? answers[answers.length - 1] : null

  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-3">
      <div className="flex items-center justify-between font-mono text-xs" style={{ color: 'var(--iven-muted)' }}>
        <span>Q{index + 1} · {current.area}</span>
        <span className="flex items-center gap-3">
          {streak >= 2 && (
            <span className="flex items-center gap-1" style={{ color: '#e8730c' }}>
              <Flame size={13} /> {streak}
            </span>
          )}
          <span style={{ color: 'var(--iven-text)' }}>{score.toLocaleString()} pts</span>
          <span style={{ color: sessionLeft < 60000 ? '#e21b3c' : 'var(--iven-text)' }}>{clock(sessionLeft)}</span>
        </span>
      </div>

      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--iven-grid)' }}>
        <div
          className="h-full rounded-full"
          style={{
            width: `${phase === 'question' ? Math.max(0, questionLeft / QUESTION_MS) * 100 : 0}%`,
            background: questionLeft < 5000 ? '#e21b3c' : 'var(--iven-accent)',
            transition: 'width 100ms linear',
          }}
        />
      </div>

      <div className="px-5 py-6 sm:py-8 text-center" style={card}>
        <p className="font-inter text-[17px] sm:text-xl font-semibold leading-snug m-0" style={{ color: 'var(--iven-text)' }}>
          {current.prompt}
        </p>
        {phase === 'question' && (
          <div className="font-mono text-3xl font-bold mt-4" style={{ color: 'var(--iven-text)' }}>
            {Math.ceil(Math.max(0, questionLeft) / 1000)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {current.choices.map((choice, i) => {
          const { bg, Icon } = TILES[i]
          const isAnswer = i === current.answer
          const dim = phase === 'feedback' && !isAnswer
          return (
            <button
              key={i}
              onClick={() => answer(i)}
              disabled={phase !== 'question'}
              className="relative flex items-center gap-3 min-h-[64px] px-4 py-3 rounded-xl text-left font-inter text-[15px] font-semibold text-white"
              style={{
                background: bg,
                opacity: dim ? (picked === i ? 0.55 : 0.25) : 1,
                boxShadow: 'inset 0 -4px 0 rgba(0,0,0,0.18)',
                transition: 'opacity 150ms',
              }}
            >
              <Icon size={22} fill="white" strokeWidth={0} className="shrink-0" />
              <span className="flex-1">{choice}</span>
              {phase === 'feedback' && isAnswer && <Check size={22} className="shrink-0" />}
              {phase === 'feedback' && picked === i && !isAnswer && <X size={22} className="shrink-0" />}
            </button>
          )
        })}
      </div>

      {lastAnswer && (
        <div ref={feedbackRef} className="px-5 py-4 flex flex-col gap-3 scroll-mb-4" style={card}>
          <div className="flex items-center justify-between gap-3">
            <div
              className="font-inter text-lg font-bold"
              style={{ color: lastAnswer.correct ? '#26890c' : '#e21b3c' }}
            >
              {lastAnswer.correct
                ? `Correct +${lastAnswer.points}`
                : lastAnswer.picked === null ? 'Time\'s up' : 'Not quite'}
            </div>
            <button
              onClick={next}
              className="inline-flex items-center gap-1.5 h-11 px-5 rounded-lg font-inter text-sm font-semibold"
              style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)' }}
            >
              {sessionLeft <= 0 || index + 1 >= deck.length ? 'See results' : 'Next'} <ArrowRight size={16} />
            </button>
          </div>
          {!lastAnswer.correct && (
            <div className="font-inter text-sm" style={{ color: 'var(--iven-text)' }}>
              Answer: <strong>{current.choices[current.answer]}</strong>
            </div>
          )}
          <div className="font-inter text-sm leading-relaxed" style={{ color: 'var(--iven-muted)' }}>{current.why}</div>
        </div>
      )}

      <button
        onClick={() => finish(answers)}
        className="self-center font-inter text-xs mt-1 underline"
        style={{ color: 'var(--iven-muted)' }}
      >
        End session now
      </button>
    </div>
  )
}

function Lobby({ attempts, misses, loading, onStart }: {
  attempts: DecaAttempt[]
  misses: string[]
  loading: boolean
  onStart: (m: DecaMode) => void
}) {
  const answered = attempts.reduce((s, a) => s + a.answered, 0)
  const correct = attempts.reduce((s, a) => s + a.correct, 0)
  const best = attempts.reduce((m, a) => Math.max(m, a.score), 0)
  const seen = new Set(attempts.flatMap(a => a.answers.map(x => x.q))).size
  const today = todayEastern()
  const doneToday = attempts.some(a => {
    const d = new Date(a.finished_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    return d === today
  })

  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-4">
      <div className="p-5 sm:p-6 flex flex-col gap-4" style={card}>
        <div>
          <div className="font-mono text-[10px] uppercase mb-1.5" style={eyebrow}>Sales Management and Leadership · Marketing exam</div>
          <h2 className="font-inter text-xl font-bold m-0" style={{ color: 'var(--iven-text)' }}>15-minute exam sprint</h2>
          <p className="font-inter text-sm mt-1.5 mb-0 leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
            20 seconds a question, faster answers score more. Questions you missed come back first until you get them right.
            {' '}On a keyboard, press 1–4 to answer and Enter for the next question.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            onClick={() => onStart('mixed')}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl font-inter text-[15px] font-bold text-white"
            style={{ background: '#1368ce', opacity: loading ? 0.6 : 1 }}
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} fill="white" />}
            {doneToday ? 'Go again' : 'Start today\'s session'}
          </button>
          {misses.length > 0 && (
            <button
              onClick={() => onStart('misses')}
              className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl font-inter text-[15px] font-bold text-white"
              style={{ background: '#e21b3c' }}
            >
              <RotateCcw size={17} /> Redo my misses ({misses.length})
            </button>
          )}
        </div>
        {doneToday && (
          <div className="font-inter text-xs flex items-center gap-1.5" style={{ color: '#26890c' }}>
            <Check size={14} /> Today&apos;s session done.
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Stat label="Sessions" value={String(attempts.length)} />
        <Stat label="Accuracy" value={answered ? `${accuracy(correct, answered)}%` : '–'} />
        <Stat label="Best score" value={best ? best.toLocaleString() : '–'} />
        <Stat label="Bank covered" value={`${seen}/${QUESTIONS.length}`} />
      </div>

      <p className="font-inter text-xs leading-relaxed m-0" style={{ color: 'var(--iven-muted)' }}>
        These are original practice questions written against the Collegiate Marketing exam areas, not official DECA items.
        Take the official sample exam too (My events → Sales Management and Leadership).
      </p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 py-3" style={card}>
      <div className="font-mono text-[9px] uppercase" style={eyebrow}>{label}</div>
      <div className="font-mono text-xl font-bold mt-1" style={{ color: 'var(--iven-text)' }}>{value}</div>
    </div>
  )
}

function AreaBars({ answers }: { answers: DecaAnswer[] }) {
  const stats = byArea(answers, id => QUESTION_BY_ID[id]?.area)
  if (stats.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {stats.map(s => {
        const pct = accuracy(s.correct, s.answered)
        return (
          <div key={s.area} className="flex items-center gap-3 font-inter text-xs">
            <span className="w-32 sm:w-48 shrink-0 truncate" style={{ color: 'var(--iven-text)' }}>{s.area}</span>
            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--iven-grid)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 70 ? '#26890c' : pct >= 50 ? '#d89e00' : '#e21b3c' }} />
            </div>
            <span className="font-mono w-14 text-right shrink-0" style={{ color: 'var(--iven-muted)' }}>{s.correct}/{s.answered}</span>
          </div>
        )
      })}
    </div>
  )
}

function MissCard({ answer }: { answer: DecaAnswer }) {
  const q = QUESTION_BY_ID[answer.q]
  if (!q) return null
  return (
    <div className="px-4 py-3.5 flex flex-col gap-1.5" style={card}>
      <div className="font-mono text-[9px] uppercase" style={eyebrow}>{q.area}</div>
      <div className="font-inter text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>{q.prompt}</div>
      <div className="font-inter text-[13px]" style={{ color: '#e21b3c' }}>
        <X size={13} className="inline -mt-0.5 mr-1" />
        {answer.picked ?? 'No answer (time ran out)'}
      </div>
      <div className="font-inter text-[13px]" style={{ color: '#26890c' }}>
        <Check size={13} className="inline -mt-0.5 mr-1" />{q.choices[0]}
      </div>
      <div className="font-inter text-[13px] leading-relaxed" style={{ color: 'var(--iven-muted)' }}>{q.why}</div>
    </div>
  )
}

function Results({ answers, saving, saveError, onRetrySave, onAgain }: {
  answers: DecaAnswer[]
  saving: boolean
  saveError: string | null
  onRetrySave: () => void
  onAgain: () => void
}) {
  const correct = answers.filter(a => a.correct).length
  const score = answers.reduce((s, a) => s + a.points, 0)
  const wrong = answers.filter(a => !a.correct)

  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-4">
      <div className="p-5 sm:p-6 text-center" style={card}>
        <div className="font-mono text-[10px] uppercase" style={eyebrow}>Session score</div>
        <div className="font-mono text-4xl sm:text-5xl font-bold my-2" style={{ color: 'var(--iven-text)' }}>{score.toLocaleString()}</div>
        <div className="font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
          {correct} of {answers.length} correct · {accuracy(correct, answers.length)}%
        </div>
        <div className="font-inter text-xs mt-3 min-h-[18px]" style={{ color: saveError ? '#e21b3c' : 'var(--iven-muted)' }}>
          {saving && 'Saving…'}
          {saveError && (
            <>Didn&apos;t save: {saveError}. <button onClick={onRetrySave} className="underline">Try again</button></>
          )}
        </div>
        <button
          onClick={onAgain}
          className="mt-3 inline-flex items-center gap-2 h-11 px-6 rounded-xl font-inter text-sm font-bold text-white"
          style={{ background: '#1368ce' }}
        >
          <RotateCcw size={16} /> Back to start
        </button>
      </div>

      {answers.length > 0 && (
        <div className="p-5" style={card}>
          <div className="font-mono text-[10px] uppercase mb-3" style={eyebrow}>By area, weakest first</div>
          <AreaBars answers={answers} />
        </div>
      )}

      {wrong.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="font-mono text-[10px] uppercase" style={eyebrow}>What you missed ({wrong.length})</div>
          {wrong.map((a, i) => <MissCard key={`${a.q}-${i}`} answer={a} />)}
        </div>
      )}
    </div>
  )
}

function Review({ attempts, misses, loading }: { attempts: DecaAttempt[]; misses: string[]; loading: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const allAnswers = useMemo(() => attempts.flatMap(a => a.answers), [attempts])
  const lastWrong = useMemo(() => {
    const map = new Map<string, DecaAnswer>()
    for (const a of attempts) for (const x of a.answers) if (!x.correct && !map.has(x.q)) map.set(x.q, x)
    return misses.map(id => map.get(id)).filter((x): x is DecaAnswer => !!x)
  }, [attempts, misses])

  if (loading) return <Loader2 className="animate-spin" size={20} style={{ color: 'var(--iven-muted)' }} />
  if (attempts.length === 0) {
    return (
      <div className="max-w-3xl p-5 font-inter text-sm" style={{ ...card, color: 'var(--iven-muted)' }}>
        Finish a session and your misses, weak areas and history show up here.
      </div>
    )
  }

  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-4">
      <div className="p-5" style={card}>
        <div className="font-mono text-[10px] uppercase mb-3" style={eyebrow}>All-time by area, weakest first</div>
        <AreaBars answers={allAnswers} />
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="font-mono text-[10px] uppercase" style={eyebrow}>
          Still to fix ({lastWrong.length}) · cleared once you get it right
        </div>
        {lastWrong.length === 0
          ? <div className="px-4 py-3 font-inter text-sm" style={{ ...card, color: '#26890c' }}>Nothing outstanding. Nice.</div>
          : lastWrong.map(a => <MissCard key={a.q} answer={a} />)}
      </div>

      <div className="flex flex-col gap-2">
        <div className="font-mono text-[10px] uppercase" style={eyebrow}>History</div>
        {attempts.slice(0, 20).map(a => (
          <div key={a.id} style={card}>
            <button
              onClick={() => setOpen(open === a.id ? null : a.id)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left font-inter text-sm"
              style={{ color: 'var(--iven-text)' }}
            >
              <span>
                {whenLabel(a.finished_at)}
                {a.mode === 'misses' && <span className="ml-2 font-mono text-[10px]" style={{ color: '#e21b3c' }}>MISSES</span>}
              </span>
              <span className="font-mono text-xs" style={{ color: 'var(--iven-muted)' }}>
                {a.correct}/{a.answered} · {a.score.toLocaleString()}
              </span>
            </button>
            {open === a.id && (
              <div className="px-3 pb-3 flex flex-col gap-2">
                {a.answers.filter(x => !x.correct).length === 0
                  ? <div className="px-1 font-inter text-xs" style={{ color: '#26890c' }}>Perfect session.</div>
                  : a.answers.filter(x => !x.correct).map((x, i) => <MissCard key={`${x.q}-${i}`} answer={x} />)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function LinkRow({ label, url }: { label: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg font-inter text-sm"
      style={{ color: 'var(--iven-text)', background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
    >
      <span>{label}</span>
      <ExternalLink size={14} className="shrink-0" style={{ color: 'var(--iven-muted)' }} />
    </a>
  )
}

function Events() {
  const today = todayEastern()
  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {[
          { ...SCDC, extra: `You planned for Jan 20 (${longDate(PREP_DEADLINE)}); the state site lists Jan 30. Confirm with your chapter.` },
          { ...ICDC, extra: ICDC.note },
        ].map(c => (
          <a key={c.label} href={c.url} target="_blank" rel="noopener noreferrer" className="p-4 flex flex-col gap-1" style={card}>
            <div className="font-mono text-[10px] uppercase" style={eyebrow}>{c.label}</div>
            <div className="font-inter text-lg font-bold" style={{ color: 'var(--iven-text)' }}>
              {longDate(c.date)} <span className="font-mono text-sm font-normal" style={{ color: 'var(--iven-accent)' }}>· {daysUntil(c.date, today)}d</span>
            </div>
            <div className="font-inter text-[13px]" style={{ color: 'var(--iven-muted)' }}>{c.place}</div>
            <div className="font-inter text-xs leading-relaxed mt-1" style={{ color: 'var(--iven-muted)' }}>{c.extra}</div>
          </a>
        ))}
      </div>

      {EVENTS.map(e => (
        <div key={e.id} className="p-5 flex flex-col gap-4" style={card}>
          <div>
            <div className="font-mono text-[10px] uppercase mb-1" style={eyebrow}>{e.kind}</div>
            <h2 className="font-inter text-lg font-bold m-0" style={{ color: 'var(--iven-text)' }}>{e.name}</h2>
            <div className="font-inter text-[13px] mt-0.5" style={{ color: 'var(--iven-muted)' }}>{e.who}</div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {e.facts.map(f => (
              <div key={f.label} className="px-3 py-2 rounded-lg" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}>
                <div className="font-mono text-[9px] uppercase" style={eyebrow}>{f.label}</div>
                <div className="font-inter text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>{f.value}</div>
              </div>
            ))}
          </div>

          {e.flag && (
            <div className="flex gap-2.5 px-3.5 py-3 rounded-lg font-inter text-[13px] leading-relaxed" style={{ background: 'rgba(216,158,0,0.12)', color: 'var(--iven-text)' }}>
              <AlertTriangle size={16} className="shrink-0 mt-0.5" style={{ color: '#d89e00' }} />
              <span>{e.flag}</span>
            </div>
          )}

          <div>
            <div className="font-mono text-[10px] uppercase mb-2" style={eyebrow}>How to win it</div>
            <ul className="m-0 pl-5 flex flex-col gap-1.5 font-inter text-sm leading-relaxed" style={{ color: 'var(--iven-text)' }}>
              {e.howToWin.map(t => <li key={t}>{t}</li>)}
            </ul>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="font-mono text-[10px] uppercase mb-0.5" style={eyebrow}>Official links</div>
            {e.links.map(l => <LinkRow key={l.url} {...l} />)}
          </div>
        </div>
      ))}

      <div className="p-5 flex flex-col gap-3" style={card}>
        <div className="font-mono text-[10px] uppercase" style={eyebrow}>Prep plan to SCDC</div>
        {PREP_PLAN.map(p => (
          <div key={p.when} className="flex gap-3 font-inter text-sm">
            <span className="w-24 shrink-0 font-semibold" style={{ color: 'var(--iven-accent)' }}>{p.when}</span>
            <span style={{ color: 'var(--iven-text)' }}>{p.what}</span>
          </div>
        ))}
        <div className="flex flex-col gap-1.5 mt-1">
          {COMPETITION_LINKS.map(l => <LinkRow key={l.url} {...l} />)}
        </div>
      </div>

      <p className="font-inter text-xs m-0" style={{ color: 'var(--iven-muted)' }}>
        Formats and dates checked {longDate(CHECKED_ON)} against deca.org and indianadeca.org.
      </p>
    </div>
  )
}

function News() {
  const [topics, setTopics] = useState<Record<string, DecaHeadline[]> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetch('/api/deca/news', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => { if (alive) setTopics(d.topics ?? {}) })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'failed') })
    return () => { alive = false }
  }, [])

  return (
    <div className="max-w-3xl w-full mx-auto flex flex-col gap-4">
      <p className="font-inter text-sm leading-relaxed m-0" style={{ color: 'var(--iven-muted)' }}>
        Judges remember a manager who connects the case to what is happening in sales right now. Each topic gives you
        an angle to use, plus this month&apos;s headlines to quote one example from.
      </p>
      {error && (
        <div className="px-4 py-3 font-inter text-sm" style={{ ...card, color: '#e21b3c' }}>
          Headlines didn&apos;t load ({error}). The angles below still apply.
        </div>
      )}
      {NEWS_TOPICS.map(t => {
        const items = topics?.[t.id]
        return (
          <div key={t.id} className="p-5 flex flex-col gap-3" style={card}>
            <h3 className="font-inter text-base font-bold m-0" style={{ color: 'var(--iven-text)' }}>{t.title}</h3>
            <p className="font-inter text-sm leading-relaxed m-0" style={{ color: 'var(--iven-text)' }}>
              <span className="font-mono text-[10px] uppercase mr-2" style={{ color: 'var(--iven-accent)' }}>Angle</span>
              {t.angle}
            </p>
            <div className="flex flex-col gap-1.5">
              {!topics && !error && <Loader2 size={16} className="animate-spin" style={{ color: 'var(--iven-muted)' }} />}
              {items && items.length === 0 && (
                <div className="font-inter text-xs" style={{ color: 'var(--iven-muted)' }}>No recent headlines.</div>
              )}
              {items?.map(h => (
                <a
                  key={h.link}
                  href={h.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2.5 rounded-lg font-inter text-[13px] leading-snug"
                  style={{ color: 'var(--iven-text)', background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
                >
                  {h.title}
                  {(h.source || h.publishedAt) && (
                    <span className="block font-mono text-[10px] mt-1" style={{ color: 'var(--iven-muted)' }}>
                      {[h.source, h.publishedAt && new Date(h.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </a>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
