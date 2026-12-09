export type CourseId = 'phys272' | 'ece20869' | 'ece20875' | 'math265'

export type ObjectiveKind = 'topic' | 'mixed' | 'exam' | 'review'

export interface StudyStep {
  label: string
  done: boolean
}

export interface StudyTopic {
  id: string
  course: CourseId
  title: string
  source: string | null
  sort: number
}

export interface StudyObjective {
  id: string
  course: CourseId
  topic_id: string | null
  kind: ObjectiveKind
  plan_date: string
  original_date: string
  title: string
  detail: string | null
  minutes: number
  steps: StudyStep[]
  sort: number
  done_at: string | null
  done_date: string | null
  score: number | null
}

export interface StudyCheck {
  id: string
  topic_id: string
  check_date: string
  clean: boolean
}

export interface StudyError {
  id: string
  course: CourseId
  topic_id: string | null
  note: string
  created_at: string
  resolved_at: string | null
}

export type Readiness = 'red' | 'yellow' | 'green'
