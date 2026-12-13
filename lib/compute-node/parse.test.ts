import { describe, expect, it } from 'vitest'
import { buildGraph, extractWikilinks, folderFromPath, isVaultNotePath, parseNote, titleFromPath } from './parse'

const meta = { commitSha: 'abc', repoUrl: 'https://github.com/x/y', updatedAt: '2026-12-12T00:00:00Z' }

describe('paths', () => {
  it('keeps markdown notes and skips Obsidian internals and templates', () => {
    expect(isVaultNotePath('SBS Digital LLC/Overview & Mission.md')).toBe(true)
    expect(isVaultNotePath('README.md')).toBe(true)
    expect(isVaultNotePath('.obsidian/app.json')).toBe(false)
    expect(isVaultNotePath('.trash/old.md')).toBe(false)
    expect(isVaultNotePath('Templates/Daily.md')).toBe(false)
    expect(isVaultNotePath('Endeavors/.gitkeep')).toBe(false)
  })

  it('derives title and top folder', () => {
    expect(titleFromPath('SBS Digital LLC/Clients/Souvenir Edition.md')).toBe('Souvenir Edition')
    expect(folderFromPath('SBS Digital LLC/Clients/Souvenir Edition.md')).toBe('SBS Digital LLC')
    expect(folderFromPath('README.md')).toBe('root')
  })
})

describe('extractWikilinks', () => {
  it('handles aliases, headings, block refs and embeds', () => {
    expect(extractWikilinks('See [[A]], [[B|label]], [[C#Heading]], [[D^block]] and ![[E]].')).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
    ])
  })

  it('ignores links in inline and fenced code', () => {
    const md = 'Use `[[wikilinks]]` like this:\n```\n[[Not A Link]]\n```\nReal: [[Real]]'
    expect(extractWikilinks(md)).toEqual(['Real'])
  })
})

describe('parseNote', () => {
  it('reads block and inline tags, aliases and updated', () => {
    const note = parseNote({
      path: 'SBS Digital LLC/SBS Digital LLC.md',
      content: '---\ntags:\n  - sbs-digital\n  - index\naliases: [SBS, Sites by Stephen]\nupdated: 2026-12-12\n---\n\n# SBS\n[[Overview & Mission]]',
    })
    expect(note.tags).toEqual(['sbs-digital', 'index'])
    expect(note.aliases).toEqual(['SBS', 'Sites by Stephen'])
    expect(note.updated).toBe('2026-12-12')
    expect(note.links).toEqual(['Overview & Mission'])
  })

  it('survives broken frontmatter', () => {
    const note = parseNote({ path: 'x.md', content: '---\ntags: [unclosed\n---\n[[Y]]' })
    expect(note.title).toBe('x')
    expect(note.links).toContain('Y')
  })

  it('does not take links from frontmatter', () => {
    const note = parseNote({ path: 'x.md', content: '---\nsource: "[[Z]]"\n---\nbody' })
    expect(note.links).toEqual([])
  })
})

describe('buildGraph', () => {
  const notes = [
    parseNote({ path: 'SBS Digital LLC/SBS Digital LLC.md', content: '[[Overview & Mission]] [[overview & mission]] [[Compute Node]] [[SBS]]' }),
    parseNote({ path: 'SBS Digital LLC/Overview & Mission.md', content: '---\naliases: [Mission]\n---\nBack to [[SBS Digital LLC]]' }),
    parseNote({ path: 'Endeavors/Plan.md', content: '[[Mission]] [[Plan]]' }),
  ]
  const g = buildGraph(notes, meta)

  it('resolves case-insensitively, dedupes pairs and skips self links', () => {
    const pairs = g.edges.map(e => `${e.source} -> ${e.target}`)
    expect(pairs).toContain('SBS Digital LLC/SBS Digital LLC.md -> SBS Digital LLC/Overview & Mission.md')
    expect(pairs.filter(p => p.includes('Overview & Mission.md') && p.includes('SBS Digital LLC.md')).length).toBe(1)
    expect(pairs.some(p => p.startsWith('Endeavors/Plan.md -> Endeavors/Plan.md'))).toBe(false)
  })

  it('resolves aliases', () => {
    expect(g.edges).toContainEqual({ source: 'Endeavors/Plan.md', target: 'SBS Digital LLC/Overview & Mission.md' })
  })

  it('creates ghost nodes for unresolved links', () => {
    const ghost = g.nodes.find(n => n.id === 'ghost:compute node')
    expect(ghost).toMatchObject({ ghost: true, title: 'Compute Node', path: null, degree: 1 })
  })

  it('counts degree', () => {
    const hub = g.nodes.find(n => n.title === 'SBS Digital LLC')!
    expect(hub.degree).toBe(3)
  })
})
