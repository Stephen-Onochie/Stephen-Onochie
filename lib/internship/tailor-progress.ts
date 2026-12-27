import type { TailorResult } from '@/types/internship'

/** One line of the Tailor route's reply (newline-delimited JSON). */
export type TailorEvent = { stage: TailorStage } | { result: TailorResult } | { error: string }

// `to` is where the bar may drift while a stage runs, `seconds` roughly how
// long it takes. Only a real event from the server starts the next stage.
export const TAILOR_STAGES = {
  reading: { label: 'Reading the posting', from: 2, to: 8, seconds: 5 },
  searching: { label: 'Their site blocked us, looking for another copy', from: 8, to: 20, seconds: 45 },
  matching: { label: 'Matching your experience to the posting', from: 20, to: 36, seconds: 25 },
  writing: { label: 'Writing your bullets', from: 36, to: 56, seconds: 25 },
  ideas: { label: 'Checking for gaps and project ideas', from: 56, to: 70, seconds: 15 },
  proofreading: { label: 'Proofreading every bullet', from: 70, to: 80, seconds: 12 },
  building: { label: 'Making the one-page PDF', from: 80, to: 86, seconds: 5 },
  copying: { label: 'Saving to OneDrive', from: 86, to: 99, seconds: 75 },
} as const

export type TailorStage = keyof typeof TAILOR_STAGES

/** Percent done: slows down toward the end of a stage and never enters the next one. */
export function tailorPercent(stage: TailorStage, elapsedMs: number): number {
  const { from, to, seconds } = TAILOR_STAGES[stage]
  const drift = 1 - Math.exp((-1.6 * Math.max(0, elapsedMs)) / (seconds * 1000))
  return Math.floor(from + (to - from) * Math.min(drift, 0.99))
}

/** Which part of the draft is being written, from the JSON received so far. */
export function draftStage(json: string): TailorStage {
  if (json.includes('"matched":')) return 'ideas'
  if (json.includes('"entries":')) return 'writing'
  return 'matching'
}

export async function readTailorEvents(body: ReadableStream<Uint8Array>, onEvent: (e: TailorEvent) => void): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = done ? '' : lines.pop() ?? ''
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line))
    if (done) return
  }
}
