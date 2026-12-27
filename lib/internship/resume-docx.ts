import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  LevelFormat,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
} from 'docx'
import { FONT_PT, sectionOrder, type Resume } from './resume'
import type { EntrySection } from './about-me'

// One fixed template: a single column of real text in reading order. No tables,
// text boxes, columns, icons, images or header/footer text, which are the parts
// applicant tracking systems drop or scramble.

const FONT = 'Times New Roman'
const SIZE = FONT_PT * 2
const RIGHT_EDGE = 7.5 * 1440
const HALF_INCH = 720

const HEADINGS: Record<EntrySection, string> = {
  experience: 'EXPERIENCE',
  projects: 'PROJECTS',
  leadership: 'LEADERSHIP & INVOLVEMENT',
}

const run = (text: string, opts: { bold?: boolean; italics?: boolean; size?: number } = {}) =>
  new TextRun({ text, font: FONT, size: SIZE, ...opts })

function heading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 90, after: 30 },
    keepNext: true,
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: '000000' } },
    children: [run(text, { bold: true })],
  })
}

function split(left: TextRun[], right: string, before = 0, opts: { bold?: boolean; italics?: boolean } = {}): Paragraph {
  return new Paragraph({
    spacing: { before },
    keepNext: true,
    tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_EDGE }],
    children: right ? [...left, run('\t'), run(right, opts)] : left,
  })
}

function bullet(text: string): Paragraph {
  return new Paragraph({ numbering: { reference: 'bullets', level: 0 }, children: [run(text)] })
}

function contactLine(contact: string): Paragraph {
  const parts = contact.split('|').map(p => p.trim()).filter(Boolean)
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    children: parts.flatMap((part, i) => {
      const link = /^\S+@\S+\.\S+$/.test(part)
        ? `mailto:${part}`
        : /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(part)
          ? part.replace(/^(?!https?:\/\/)/, 'https://')
          : null
      const node = link ? new ExternalHyperlink({ link, children: [run(part)] }) : run(part)
      return i ? [run(' | '), node] : [node]
    }),
  })
}

export async function buildResumeDocx(r: Resume): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [run(r.name.toUpperCase(), { bold: true, size: 32 })] }),
    contactLine(r.contact),
    heading('EDUCATION'),
    split([run(r.school, { bold: true })], r.schoolPlace),
    split([run(r.degree, { italics: true })], r.graduation, 0, { italics: true }),
    ...[r.gpaLine, ...r.educationLines].filter(Boolean).map(bullet),
    ...(r.coursework.length ? [bullet(`Coursework: ${r.coursework.join(', ')}`)] : []),
    heading(r.track === 'engineering' ? 'TECHNICAL SKILLS' : 'SKILLS'),
    ...r.skills.map(g => new Paragraph({ children: [run(`${g.group}: `, { bold: true }), run(g.items.join(', '))] })),
  ]

  for (const section of sectionOrder(r.track)) {
    const entries = r.entries.filter(e => e.section === section)
    if (!entries.length) continue
    children.push(heading(HEADINGS[section]))
    for (const e of entries) {
      children.push(split([run(e.name, { bold: true })], e.role ? e.place : e.dates, 40))
      if (e.role) children.push(split([run(e.role, { italics: true })], e.dates, 0, { italics: true }))
      children.push(...e.bullets.map(bullet))
    }
  }

  const doc = new Document({
    title: `${r.name} Resume`,
    creator: r.name,
    styles: {
      default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { before: 0, after: 0, line: 235 } } } },
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 280, hanging: 180 } }, run: { font: FONT } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: HALF_INCH, bottom: HALF_INCH, left: HALF_INCH, right: HALF_INCH },
          },
        },
        children,
      },
    ],
  })
  return Packer.toBuffer(doc)
}
