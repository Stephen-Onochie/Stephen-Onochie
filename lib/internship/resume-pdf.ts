import { PDFArray, PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import { sectionOrder, trimOne, type Resume } from './resume'
import type { EntrySection } from './about-me'

// The one resume template, drawn straight to PDF: a single column of real text
// in reading order, in Times. No tables, columns, icons or images, which are
// the parts applicant tracking systems drop or scramble. Drawing it here means
// the page fit is measured, not estimated.

const PAGE = { width: 612, height: 792, margin: 36 }
const WIDTH = PAGE.width - PAGE.margin * 2
const HEIGHT = PAGE.height - PAGE.margin * 2
const MIN_SIZE = 10
const MAX_SIZE = 11.5
const INDENT = 14

const HEADINGS: Record<EntrySection, string> = {
  experience: 'EXPERIENCE',
  projects: 'PROJECTS',
  leadership: 'LEADERSHIP & INVOLVEMENT',
}

type Style = 'regular' | 'bold' | 'italic'
type Fonts = Record<Style, PDFFont>
interface Run { text: string; style: Style }
interface Line {
  runs: { text: string; style: Style; x: number; link?: string }[]
  size: number
  /** Space above, before stretching. */
  gap: number
  stretch: number
  rule?: boolean
}

// The built-in Times covers Western text only; anything else becomes its plain
// equivalent or is dropped, instead of failing the whole resume.
export function printable(text: string): string {
  return Array.from(text.replace(/[\u2010\u2011\u2212]/g, '-').replace(/\u00a0/g, ' '))
    .map(ch => (/[\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122]/.test(ch) ? ch : ch.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')))
    .join('')
}

function linkFor(part: string): string | undefined {
  if (/^\S+@\S+\.\S+$/.test(part)) return `mailto:${part}`
  if (/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(part)) return part.replace(/^(?!https?:\/\/)/, 'https://')
  return undefined
}

function layout(r: Resume, fonts: Fonts, size: number): Line[] {
  const lines: Line[] = []
  const width = (text: string, style: Style, at = size) => fonts[style].widthOfTextAtSize(text, at)

  const wrap = (runs: Run[], x: number, gap = 0, stretch = 0, bullet = false) => {
    const words = runs.flatMap(run => printable(run.text).split(' ').filter(Boolean).map(text => ({ text, style: run.style })))
    let current: { text: string; style: Style }[] = []
    let used = 0
    let first = true
    const flush = () => {
      if (!current.length) return
      const out: Line['runs'] = first && bullet ? [{ text: '•', style: 'regular', x: x - 9 }] : []
      let at = x
      // Neighbouring words of one style are drawn together so text extraction keeps the spaces.
      for (let i = 0; i < current.length; ) {
        let j = i
        while (j < current.length && current[j].style === current[i].style) j++
        const text = current.slice(i, j).map(w => w.text).join(' ') + (j < current.length ? ' ' : '')
        out.push({ text, style: current[i].style, x: at })
        at += width(text, current[i].style)
        i = j
      }
      lines.push({ runs: out, size, gap: first ? gap : 0, stretch: first ? stretch : 0 })
      first = false
      current = []
      used = 0
    }
    for (const word of words) {
      const w = width(word.text, word.style)
      const space = current.length ? width(' ', word.style) : 0
      if (current.length && x + used + space + w > WIDTH) flush()
      used += (current.length ? width(' ', word.style) : 0) + w
      current.push(word)
    }
    flush()
  }

  const centered = (parts: { text: string; link?: string }[], style: Style, at: number) => {
    const total = parts.reduce((n, p) => n + width(p.text, style, at), 0)
    let x = (WIDTH - total) / 2
    lines.push({
      size: at, gap: 0, stretch: 0,
      runs: parts.map(p => {
        const run = { text: p.text, style, x, link: p.link }
        x += width(p.text, style, at)
        return run
      }),
    })
  }
  const heading = (text: string) => lines.push({ runs: [{ text, style: 'bold', x: 0 }], size, gap: size * 0.45, stretch: 2, rule: true })
  const split = (left: string, style: Style, right: string, rightStyle: Style, gap = 0, stretch = 0) => {
    const l = printable(left)
    const rt = printable(right)
    lines.push({
      size, gap, stretch,
      runs: [{ text: l, style, x: 0 }, ...(rt ? [{ text: rt, style: rightStyle, x: WIDTH - width(rt, rightStyle) }] : [])],
    })
  }
  const bullet = (text: string) => wrap([{ text, style: 'regular' }], INDENT, 0, 0, true)

  centered([{ text: printable(r.name).toUpperCase() }], 'bold', size * 1.6)
  const contact = r.contact.split('|').map(p => printable(p).trim()).filter(Boolean)
  centered(contact.flatMap((p, i) => (i ? [{ text: ' | ' }, { text: p, link: linkFor(p) }] : [{ text: p, link: linkFor(p) }])), 'regular', Math.min(size, 10.5))

  heading('EDUCATION')
  split(r.school, 'bold', r.schoolPlace, 'regular')
  split(r.degree, 'italic', r.graduation, 'italic')
  for (const line of [r.gpaLine, ...r.educationLines].filter(Boolean)) bullet(line)
  if (r.coursework.length) bullet(`Coursework: ${r.coursework.join(', ')}`)

  heading(r.track === 'sales' ? 'SKILLS' : 'TECHNICAL SKILLS')
  for (const g of r.skills) wrap([{ text: `${g.group}:`, style: 'bold' }, { text: g.items.join(', '), style: 'regular' }], 0)

  for (const section of sectionOrder(r.track)) {
    const entries = r.entries.filter(e => e.section === section)
    if (!entries.length) continue
    heading(HEADINGS[section])
    entries.forEach((e, i) => {
      split(e.name, 'bold', e.role ? e.place : e.dates, 'regular', i ? size * 0.2 : 0, i ? 1 : 0)
      if (e.role) split(e.role, 'italic', e.dates, 'italic')
      e.bullets.forEach(bullet)
    })
  }
  return lines
}

const lineHeight = (l: Line) => l.size * 1.17 + (l.rule ? 3 : 0)
const heightOf = (lines: Line[]) => lines.reduce((n, l) => n + l.gap + lineHeight(l), 0)

export interface BuiltPdf {
  pdf: Buffer
  /** Bullets or entries cut to keep it to one page. */
  trimmed: number
}

export async function buildResumePdf(resume: Resume): Promise<BuiltPdf> {
  const doc = await PDFDocument.create()
  doc.setTitle(`${resume.name} Resume`)
  doc.setAuthor(resume.name)
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
  }

  let r = resume
  let trimmed = 0
  while (r.entries.length && heightOf(layout(r, fonts, MIN_SIZE)) > HEIGHT) {
    r = trimOne(r)
    trimmed++
  }
  let size = MIN_SIZE
  while (size + 0.25 <= MAX_SIZE && heightOf(layout(r, fonts, size + 0.25)) <= HEIGHT) size += 0.25
  const lines = layout(r, fonts, size)
  const weight = lines.reduce((n, l) => n + l.stretch, 0)
  // Leftover space goes between sections and entries, up to a point where it
  // would start to look sparse.
  const extra = weight ? Math.min(5, (HEIGHT - heightOf(lines)) / weight) : 0

  const page = doc.addPage([PAGE.width, PAGE.height])
  const black = rgb(0, 0, 0)
  const links: ReturnType<typeof doc.context.register>[] = []
  let y = PAGE.height - PAGE.margin
  for (const line of lines) {
    y -= line.gap + line.stretch * extra
    const baseline = y - line.size * 0.9
    for (const run of line.runs) {
      const x = PAGE.margin + run.x
      page.drawText(run.text, { x, y: baseline, size: line.size, font: fonts[run.style], color: black })
      if (run.link) {
        links.push(doc.context.register(doc.context.obj({
          Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0],
          Rect: [x, baseline - 2, x + fonts[run.style].widthOfTextAtSize(run.text, line.size), baseline + line.size],
          A: { Type: 'Action', S: 'URI', URI: PDFString.of(run.link) },
        })))
      }
    }
    y -= lineHeight(line)
    if (line.rule) page.drawLine({ start: { x: PAGE.margin, y: y + 2 }, end: { x: PAGE.width - PAGE.margin, y: y + 2 }, thickness: 0.6, color: black })
  }
  if (links.length) page.node.set(PDFName.of('Annots'), doc.context.obj(links) as PDFArray)
  return { pdf: Buffer.from(await doc.save()), trimmed }
}
