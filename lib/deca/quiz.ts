import type { DecaAnswer, DecaArea, DecaAttempt, DecaQuestion, DeckCard } from '@/types/deca'

export const SESSION_MS = 15 * 60 * 1000
export const QUESTION_MS = 20 * 1000
export const MAX_POINTS = 1000

// Kahoot's scoring: a correct answer earns between 500 and 1000 points,
// falling linearly with how much of the timer was used.
export function pointsFor(correct: boolean, ms: number, limitMs = QUESTION_MS): number {
  if (!correct) return 0
  const used = Math.min(Math.max(ms, 0), limitMs) / limitMs
  return Math.round(MAX_POINTS * (1 - used / 2))
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function toCard(question: DecaQuestion, rand: () => number = Math.random): DeckCard {
  const order = shuffle([0, 1, 2, 3], rand)
  return {
    id: question.id,
    area: question.area,
    prompt: question.prompt,
    choices: order.map(i => question.choices[i]),
    answer: order.indexOf(0),
    why: question.why,
  }
}

// Ids answered wrong (or timed out) most recently and not answered right since.
export function outstandingMisses(attempts: DecaAttempt[]): string[] {
  const latest = new Map<string, { correct: boolean; at: string }>()
  for (const attempt of attempts) {
    for (const a of attempt.answers) {
      const prev = latest.get(a.q)
      if (!prev || attempt.finished_at > prev.at) latest.set(a.q, { correct: a.correct, at: attempt.finished_at })
    }
  }
  return Array.from(latest.entries()).filter(([, v]) => !v.correct).map(([id]) => id)
}

// Misses come first so a 15-minute session revisits them before new ground,
// then never-seen questions, then everything else.
export function buildDeck(
  bank: DecaQuestion[],
  opts: { misses?: string[]; seen?: Set<string>; onlyMisses?: boolean; rand?: () => number } = {},
): DeckCard[] {
  const rand = opts.rand ?? Math.random
  const missSet = new Set(opts.misses ?? [])
  const seen = opts.seen ?? new Set<string>()
  const missed = shuffle(bank.filter(x => missSet.has(x.id)), rand)
  if (opts.onlyMisses) return missed.map(x => toCard(x, rand))
  const fresh = shuffle(bank.filter(x => !missSet.has(x.id) && !seen.has(x.id)), rand)
  const rest = shuffle(bank.filter(x => !missSet.has(x.id) && seen.has(x.id)), rand)
  return [...missed, ...fresh, ...rest].map(x => toCard(x, rand))
}

export interface AreaStat {
  area: DecaArea
  answered: number
  correct: number
}

export function byArea(answers: DecaAnswer[], areaOf: (id: string) => DecaArea | undefined): AreaStat[] {
  const map = new Map<DecaArea, AreaStat>()
  for (const a of answers) {
    const area = areaOf(a.q)
    if (!area) continue
    const stat = map.get(area) ?? { area, answered: 0, correct: 0 }
    stat.answered += 1
    if (a.correct) stat.correct += 1
    map.set(area, stat)
  }
  return Array.from(map.values()).sort((x, y) => x.correct / x.answered - y.correct / y.answered || y.answered - x.answered)
}

export function accuracy(correct: number, answered: number): number {
  return answered ? Math.round((correct / answered) * 100) : 0
}

export function daysUntil(dateStr: string, today: string): number {
  const [y1, m1, d1] = dateStr.split('-').map(Number)
  const [y2, m2, d2] = today.split('-').map(Number)
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000)
}
