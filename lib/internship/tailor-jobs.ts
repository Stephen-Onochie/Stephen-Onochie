import { useSyncExternalStore } from 'react'
import type { TailorResult } from '@/types/internship'
import { readTailorEvents, type TailorStage } from './tailor-progress'

export interface TailorJob {
  stage: TailorStage
  stageAt: number
  running: boolean
  result: TailorResult | null
  error: string
}

// Kept outside the card so closing it, or opening another, loses nothing.
const jobs = new Map<string, TailorJob>()
const listeners = new Set<() => void>()

function update(id: string, patch: Partial<TailorJob>) {
  jobs.set(id, { ...jobs.get(id)!, ...patch })
  listeners.forEach(l => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTailorJob(applicationId: string): TailorJob | null {
  return useSyncExternalStore(subscribe, () => jobs.get(applicationId) ?? null, () => null)
}

export async function startTailor(applicationId: string, onResult: (result: TailorResult) => void): Promise<void> {
  if (jobs.get(applicationId)?.running) return
  jobs.set(applicationId, { stage: 'reading', stageAt: Date.now(), running: true, result: null, error: '' })
  update(applicationId, {})
  let result = null as TailorResult | null
  let error = ''
  try {
    const res = await fetch('/api/internship/tailor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ application_id: applicationId }),
    })
    if (!res.ok || !res.body) {
      error = (await res.json().catch(() => null))?.error ?? 'The resume failed. Try again.'
    } else {
      await readTailorEvents(res.body, e => {
        if ('stage' in e) update(applicationId, { stage: e.stage, stageAt: Date.now() })
        else if ('result' in e) result = e.result
        else error = e.error
      })
      if (!result && !error) error = 'The resume took too long. Try again.'
    }
  } catch {
    error = 'The connection dropped before the resume finished. Try again.'
  }
  // The card's notes change before the report shows.
  if (result) onResult(result)
  update(applicationId, { running: false, result, error, ...(result ? { stage: 'copying' as const, stageAt: Date.now() } : {}) })
}
