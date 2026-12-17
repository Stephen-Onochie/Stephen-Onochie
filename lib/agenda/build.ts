import { COURSES, daysUntil, examIsOver } from '@/lib/study/courses'
import { addDaysToDateStr, easternDateStr, easternWeekday } from '@/lib/dates'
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

export interface AgendaData {
  objectives: { course: string; minutes: number; plan_date: string }[]
  interviews: { id: string; type: string; scheduled_at: string; company: string | null }[]
  contacts: { id: string; name: string; company: string | null; next_action: string | null; next_action_date: string }[]
  deadlines: { id: string; company: string; role_title: string; deadline: string }[]
  bubbles: { id: string; title: string; expires_at: string }[]
  fasts: { id: string; started_at: string }[]
  waves: { session_date: string; session_type: string }[]
  washDay: number | null
  reading: { session_date: string; minutes: number | null }[]
  readingGoal: number | null
  nodes: { host_name: string; received_at: string }[]
}

// A routine you have stopped using should not nag: it counts as live only if it
// was used in the last two weeks.
const ROUTINE_DAYS = 14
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

  for (const c of COURSES) {
    if (!c.examAt || examIsOver(c.id, now)) continue
    const days = daysUntil(c.examAt, today)
    if (days <= SOON_DAYS) {
      items.push({
        id: `exam:${c.id}`,
        app: 'study',
        title: `${c.code} ${c.examLabel?.split(' · ')[0] ?? 'exam'}`,
        detail: formatDue(new Date(c.examAt).toISOString(), now),
        href: '/apps/study',
        urgent: days <= 1,
      })
    }
  }
  for (const c of COURSES) {
    const due = d.objectives.filter(o => o.course === c.id && o.plan_date <= today)
    if (!due.length || examIsOver(c.id, now)) continue
    items.push({
      id: `study:${c.id}`,
      app: 'study',
      title: `Study ${c.name}`,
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
  if (d.waves.some(w => w.session_date >= routineSince)) {
    const done = new Set(d.waves.filter(w => w.session_date === today).map(w => w.session_type))
    const left = ['morning', 'afternoon', 'evening'].filter(s => !done.has(s))
    if (d.washDay === easternWeekday(now) && !done.has('wash')) left.push('wash day')
    if (left.length) {
      items.push({ id: 'waves', app: 'waves', title: 'Brush waves', detail: `Left: ${left.join(', ')}`, href: '/apps/waves', urgent: false })
    }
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
