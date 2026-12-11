export type DecaArea =
  | 'Selling'
  | 'Sales Management'
  | 'Customer Relations'
  | 'Communications'
  | 'Emotional Intelligence'
  | 'Professional Development'
  | 'Human Resources Management'
  | 'Business Law'
  | 'Economics'
  | 'Financial Analysis'
  | 'Information Management'
  | 'Marketing-Information Management'
  | 'Market Planning'
  | 'Marketing'
  | 'Channel Management'
  | 'Pricing'
  | 'Product/Service Management'
  | 'Promotion'
  | 'Operations'
  | 'Strategic Management'

export interface DecaQuestion {
  id: string
  area: DecaArea
  prompt: string
  choices: [string, string, string, string]
  why: string
}

export interface DeckCard {
  id: string
  area: DecaArea
  prompt: string
  choices: string[]
  answer: number
  why: string
}

export interface DecaAnswer {
  q: string
  // The picked choice's text, not its index: choices are reshuffled every deck.
  picked: string | null
  correct: boolean
  ms: number
  points: number
}

export type DecaMode = 'mixed' | 'misses'

export interface DecaAttempt {
  id: string
  started_at: string
  finished_at: string
  mode: DecaMode
  score: number
  answered: number
  correct: number
  answers: DecaAnswer[]
}

export interface DecaHeadline {
  title: string
  link: string
  source?: string
  publishedAt?: string
}
