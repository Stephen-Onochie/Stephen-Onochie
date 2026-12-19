// A course slug from study_courses (e.g. 'com318').
export type CourseId = string

export type ObjectiveKind = 'topic' | 'mixed' | 'exam' | 'review'

export type CourseKind = 'course' | 'org'

export type AiPolicy = 'none' | 'planning' | 'open'

export interface GradeGroup {
  key: string
  label: string
  points: number
  drop_lowest?: number
}

export interface GradeStep {
  letter: string
  min: number
}

export interface Grading {
  groups: GradeGroup[]
  scale: GradeStep[]
  target?: string
}

export interface CourseLink {
  label: string
  url: string
}

export interface StudyCourse {
  id: string
  slug: CourseId
  code: string
  name: string
  term: string | null
  kind: CourseKind
  color: string
  instructor: string | null
  links: CourseLink[]
  rules: string | null
  grading: Grading | null
  ai_policy: AiPolicy
  sort: number
  archived_at: string | null
}

export type AssignmentKind = 'quiz' | 'exam' | 'homework' | 'project' | 'reading' | 'task' | 'other'

export type AssignmentStatus = 'todo' | 'in_progress' | 'done' | 'skipped'

export interface StudyAssignment {
  id: string
  course: CourseId
  title: string
  kind: AssignmentKind
  grade_group: string | null
  opens_at: string | null
  due_at: string | null
  target_date: string | null
  status: AssignmentStatus
  points_possible: number | null
  points_earned: number | null
  minutes: number | null
  notes: string | null
  link: string | null
  sort: number
  done_at: string | null
}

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
