import { describe, expect, it } from 'vitest'
import { TAILOR_STAGES, draftStage, readTailorEvents, tailorPercent, type TailorEvent, type TailorStage } from './tailor-progress'

const stages = Object.keys(TAILOR_STAGES) as TailorStage[]

describe('tailorPercent', () => {
  it('only moves forward and stays inside its stage', () => {
    let last = 0
    for (const stage of stages) {
      for (const s of [0, 5, 30, 600]) {
        const pct = tailorPercent(stage, s * 1000)
        expect(pct).toBeGreaterThanOrEqual(last)
        expect(pct).toBeLessThan(TAILOR_STAGES[stage].to)
        last = pct
      }
    }
  })
})

describe('draftStage', () => {
  it('follows the draft as its fields arrive', () => {
    expect(draftStage('')).toBe('matching')
    expect(draftStage('{"track":"sales","skills":[]')).toBe('matching')
    expect(draftStage('{"track":"sales","entries":[{')).toBe('writing')
    expect(draftStage('{"entries":[],"matched":["a"')).toBe('ideas')
  })
})

describe('readTailorEvents', () => {
  it('joins events split across chunks, including inside a character', async () => {
    const bytes = new TextEncoder().encode('{"stage":"reading"}\n{"error":"It’s blocked"}\n')
    const cut = bytes.indexOf(0xe2) + 1
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const part of [bytes.slice(0, 7), bytes.slice(7, cut), bytes.slice(cut)]) c.enqueue(part)
        c.close()
      },
    })
    const seen: TailorEvent[] = []
    await readTailorEvents(body, e => seen.push(e))
    expect(seen).toEqual([{ stage: 'reading' }, { error: 'It’s blocked' }])
  })
})
