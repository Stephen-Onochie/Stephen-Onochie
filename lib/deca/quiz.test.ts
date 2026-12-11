import { describe, expect, it } from 'vitest'
import { QUESTIONS, QUESTION_BY_ID } from './questions'
import { accuracy, buildDeck, byArea, daysUntil, outstandingMisses, pointsFor, toCard } from './quiz'
import type { DecaAttempt } from '@/types/deca'

function seeded(seed = 1) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

describe('question bank', () => {
  it('has unique ids and four distinct choices each', () => {
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(QUESTIONS.length)
    for (const q of QUESTIONS) expect(new Set(q.choices).size).toBe(4)
  })

  it('has enough questions for a 15-minute session', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(45)
  })
})

describe('pointsFor', () => {
  it('gives 1000 for an instant correct answer and 500 at the buzzer', () => {
    expect(pointsFor(true, 0)).toBe(1000)
    expect(pointsFor(true, 20000)).toBe(500)
    expect(pointsFor(true, 10000)).toBe(750)
  })
  it('gives nothing for a wrong answer', () => {
    expect(pointsFor(false, 0)).toBe(0)
  })
})

describe('toCard', () => {
  it('keeps the correct choice findable after shuffling', () => {
    const rand = seeded(7)
    for (const q of QUESTIONS) {
      const card = toCard(q, rand)
      expect(card.choices[card.answer]).toBe(q.choices[0])
      expect(card.choices.slice().sort()).toEqual(q.choices.slice().sort())
    }
  })
})

describe('buildDeck', () => {
  it('puts outstanding misses first', () => {
    const misses = ['fin-03', 'sel-05']
    const deck = buildDeck(QUESTIONS, { misses, rand: seeded(3) })
    expect(deck.slice(0, 2).map(c => c.id).sort()).toEqual(misses.slice().sort())
    expect(deck).toHaveLength(QUESTIONS.length)
  })
  it('returns only misses in misses mode', () => {
    const deck = buildDeck(QUESTIONS, { misses: ['pr-01'], onlyMisses: true })
    expect(deck.map(c => c.id)).toEqual(['pr-01'])
  })
})

describe('outstandingMisses', () => {
  it('clears a miss once it is answered right later', () => {
    const attempts = [
      { finished_at: '2026-12-10T10:00:00Z', answers: [{ q: 'a', correct: false }, { q: 'b', correct: false }] },
      { finished_at: '2026-12-11T10:00:00Z', answers: [{ q: 'a', correct: true }] },
    ] as unknown as DecaAttempt[]
    expect(outstandingMisses(attempts)).toEqual(['b'])
  })
})

describe('byArea / accuracy / daysUntil', () => {
  it('sorts the weakest area first', () => {
    const stats = byArea(
      [
        { q: 'sel-01', picked: null, correct: true, ms: 1, points: 1 },
        { q: 'pr-01', picked: null, correct: false, ms: 1, points: 0 },
      ],
      id => QUESTION_BY_ID[id]?.area,
    )
    expect(stats[0].area).toBe('Pricing')
  })
  it('handles zero answered', () => {
    expect(accuracy(0, 0)).toBe(0)
  })
  it('counts calendar days', () => {
    expect(daysUntil('2027-01-30', '2026-12-11')).toBe(50)
  })
})
