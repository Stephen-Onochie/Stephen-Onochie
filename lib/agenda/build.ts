import { daysBetween } from '@/lib/study/courses'
import { dueSoon, formatWhen, hasClosed, type Timing } from '@/lib/study/assignments'
import { addDaysToDateStr, easternDateStr } from '@/lib/dates'
import { formatDay, weekOf } from '@/lib/hair/weeks'
import { formatDue } from '@/lib/todo/dates'
import { PREP_DEADLINE, SCDC } from '@/lib/deca/events'

// What the other mini apps need from you today, in one list. Todo's Today view,
// the dashboard and the MCP server all read it from here.

export interface AgendaItem {
  id: string
  // Nav registry id of the app it belongs to.
  app: string
  title: string
  detail: string | null
  href: string
  // Needs doing today, as opposed to worth knowing about.
  urgent: boolean
}

export type AgendaAssignment = Timing & { id: string; course: string; title: string; kind: string }

export interface AgendaData {
  // Active (unarchived) courses only; study work for any other course is ignored.
  courses: { slug: string; code: string; name: string }[]
  assignments: AgendaAssignment[]
  objectives: { course: string; minutes: number; plan_date: string }[]
  interviews: { id: string; type: string; scheduled_at: string; company: string | null }[]
  contacts: { id: string; name: string; company: string | null; next_action: string | null; next_action_date: string }[]
  deadlines: { id: string; company: string; role_title: string; deadline: string }[]
  bubbles: { id: string; title: string; expires_at: string }[]
  fasts: { id: string; started_at: string }[]
  hairPhotos: { taken_on: string }[]
  reading: { session_date: string; minutes: number | null }[]
  readingGoal: number | null
  nodes: { host_name: string; received_at: string }[]
}

// A routine you have stopped using should not nag: it counts as live only if it
// was used in the last two weeks.
const ROUTINE_DAYS = 14
export const HAIR_ROUTINE_DAYS = 28
const SOON_DAYS = 7
const NODE_SILENT_MS = 10 * 60_000

function minutesLabel(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ')
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function buildAgenda(d: AgendaData, now: Date = new Date()): AgendaItem[] {
  const today = easternDateStr(now)
  const dayOf = (iso: string) => easternDateStr(new Date(iso))
  const horizon = addDaysToDateStr(today, SOON_DAYS)
  const items: AgendaItem[] = []

  const course = new Map(d.courses.map(c => [c.slug, c]))
  const live = d.assignments.filter(a => course.has(a.course) && !hasClosed(a, now))

  for (const a of live) {
    if (a.kind !== 'exam' || !a.due_at) continue
    const starts = a.opens_at && new Date(a.opens_at) > now ? a.opens_at : null
    const day = easternDateStr(new Date(starts ?? a.due_at))
    const days = daysBetween(today, day)
    if (days > SOON_DAYS) continue
    items.push({
      id: `exam:${a.id}`,
      app: 'study',
      title: `${course.get(a.course)!.code} ${a.title}`,
      detail: starts ? `Opens ${formatDue(starts, now)}, closes ${formatWhen(a.due_at)}` : `Closes ${formatDue(a.due_at, now)}`,
      href: '/apps/study',
      urgent: days <= 1,
    })
  }
  const work = dueSoon(live.filter(a => a.kind !== 'exam'), now)
  for (const c of d.courses) {
    const mine = work.filter(a => a.course === c.slug)
    if (!mine.length) continue
    const kinds = new Set(mine.map(a => a.kind))
    const noun = kinds.size === 1 && mine[0].kind === 'quiz' ? 'quiz' : 'assignment'
    const many = mine.length === 1 ? mine[0].title : noun === 'quiz' ? `${mine.length} quizzes` : `${mine.length} assignments`
    const next = mine.find(a => a.due_at)
    items.push({
      id: `assignments:${c.slug}`,
      app: 'study',
      title: `${c.code}: ${many}`,
      detail: next?.due_at ? `${mine.length === 1 ? 'Closes' : 'First closes'} ${formatDue(next.due_at, now)}` : null,
      href: '/apps/study',
      urgent: true,
    })
  }
  for (const c of d.courses) {
    const due = d.objectives.filter(o => o.course === c.slug && o.plan_date <= today)
    if (!due.length) continue
    items.push({
      id: `study:${c.slug}`,
      app: 'study',
      title: `Study ${c.code}`,
      detail: `${plural(due.length, 'objective')}, ${minutesLabel(due.reduce((s, o) => s + o.minutes, 0))}`,
      href: '/apps/study',
      urgent: true,
    })
  }

  for (const i of d.interviews) {
    if (new Date(i.scheduled_at) < now || dayOf(i.scheduled_at) > horizon) continue
    items.push({
      id: `interview:${i.id}`,
      app: 'internship',
      title: `Interview${i.company ? ` with ${i.company}` : ''}`,
      detail: formatDue(i.scheduled_at, now),
      href: '/apps/internship?tab=interviews',
      urgent: dayOf(i.scheduled_at) <= addDaysToDateStr(today, 1),
    })
  }
  const followUps = d.contacts.filter(c => dayOf(c.next_action_date) <= today)
  // One line per person is useful for a few; a backlog is one line in total.
  if (followUps.length > 3) {
    items.push({
      id: 'followups',
      app: 'internship',
      title: plural(followUps.length, 'follow-up') + ' due',
      detail: followUps.map(c => c.name).join(', '),
      href: '/apps/internship?tab=contacts',
      urgent: true,
    })
  } else {
    for (const c of followUps) {
      items.push({
        id: `followup:${c.id}`,
        app: 'internship',
        title: c.next_action ? `${c.next_action} (${c.name})` : `Follow up with ${c.name}`,
        detail: c.company,
        href: '/apps/internship?tab=contacts',
        urgent: true,
      })
    }
  }
  for (const a of d.deadlines) {
    const day = dayOf(a.deadline)
    if (day < today || day > addDaysToDateStr(today, 3)) continue
    items.push({
      id: `deadline:${a.id}`,
      app: 'internship',
      title: `Apply: ${a.company}`,
      detail: `${a.role_title}, closes ${formatDue(a.deadline, now).split(' ')[0].toLowerCase()}`,
      href: '/apps/internship',
      urgent: day === today,
    })
  }

  for (const [date, label] of [[PREP_DEADLINE, 'DECA prep deadline'], [SCDC.date, SCDC.label]] as const) {
    if (date < today || date > addDaysToDateStr(today, 14)) continue
    const n = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
    items.push({
      id: `deca:${date}`,
      app: 'deca',
      title: label,
      detail: n === 0 ? 'Today' : `In ${plural(n, 'day')}`,
      href: '/apps/deca',
      urgent: n <= 1,
    })
  }

  const routineSince = addDaysToDateStr(today, -ROUTINE_DAYS)
  // Weekly, so it takes a month without a photo to count as dropped. A skipped
  // angle is a choice: one photo is enough to clear the week.
  const lastHair = d.hairPhotos.map(p => p.taken_on).sort().at(-1)
  if (lastHair && lastHair >= addDaysToDateStr(today, -HAIR_ROUTINE_DAYS) && lastHair < weekOf(today)) {
    items.push({ id: 'hair', app: 'waves', title: 'Take hair photos', detail: `Last taken ${formatDay(lastHair)}`, href: '/apps/hair', urgent: weekOf(today) === today })
  }
  if (d.readingGoal && d.reading.some(r => r.session_date >= routineSince)) {
    const read = d.reading.filter(r => r.session_date === today).reduce((s, r) => s + (r.minutes ?? 0), 0)
    if (read < d.readingGoal) {
      items.push({ id: 'reading', app: 'reading', title: `Read ${d.readingGoal - read} more minutes`, detail: null, href: '/apps/reading', urgent: false })
    }
  }
  for (const f of d.fasts) {
    items.push({ id: `fast:${f.id}`, app: 'fast', title: 'Fast in progress', detail: `Since ${formatDue(f.started_at, now)}`, href: '/apps/fast', urgent: false })
  }
  for (const b of d.bubbles) {
    items.push({ id: `bubble:${b.id}`, app: 'bubbles', title: `Decide: ${b.title}`, detail: 'Expires within a day', href: '/apps/bubbles', urgent: false })
  }
  for (const n of d.nodes) {
    if (now.getTime() - new Date(n.received_at).getTime() < NODE_SILENT_MS) continue
    items.push({ id: `node:${n.host_name}`, app: 'compute-node', title: `${n.host_name} is offline`, detail: `Last seen ${formatDue(n.received_at, now)}`, href: '/apps/compute-node?tab=metrics', urgent: false })
  }

  return items.map((item, i) => ({ item, i })).sort((a, b) => Number(b.item.urgent) - Number(a.item.urgent) || a.i - b.i).map(x => x.item)
}
