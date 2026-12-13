import matter from 'gray-matter'
import type { VaultEdge, VaultGraph, VaultNode } from '@/types/compute-node'

export interface ParsedNote {
  path: string
  title: string
  folder: string
  tags: string[]
  aliases: string[]
  updated: string | null
  links: string[]
}

export interface VaultFile {
  path: string
  content: string
}

const EXCLUDED_PREFIXES = ['.obsidian/', '.trash/', 'Templates/']

export function isVaultNotePath(path: string): boolean {
  if (!path.toLowerCase().endsWith('.md')) return false
  return !EXCLUDED_PREFIXES.some(p => path.startsWith(p))
}

export function titleFromPath(path: string): string {
  const base = path.split('/').pop() ?? path
  return base.replace(/\.md$/i, '')
}

export function folderFromPath(path: string): string {
  const parts = path.split('/')
  return parts.length > 1 ? parts[0] : 'root'
}

function toStringList(value: unknown): string[] {
  if (value == null) return []
  const raw = Array.isArray(value) ? value : String(value).split(',')
  return raw
    .map(v => String(v).trim().replace(/^#/, ''))
    .filter(Boolean)
}

function toDateString(value: unknown): string | null {
  if (value == null || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10)
  return String(value)
}

// Links inside code are documentation about links, not links (the vault README
// writes `[[wikilinks]]` to explain the convention).
export function stripCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/~~~[\s\S]*?~~~/g, '').replace(/`[^`\n]*`/g, '')
}

export function extractWikilinks(markdown: string): string[] {
  const out: string[] = []
  const re = /!?\[\[([^\]\n]+?)\]\]/g
  for (const m of Array.from(stripCode(markdown).matchAll(re))) {
    const target = m[1].split('|')[0].split('#')[0].split('^')[0].trim()
    if (target) out.push(target)
  }
  return out
}

function safeMatter(content: string): { data: Record<string, unknown>; body: string } {
  try {
    const parsed = matter(content)
    return { data: parsed.data ?? {}, body: parsed.content }
  } catch {
    return { data: {}, body: content }
  }
}

export function parseNote(file: VaultFile): ParsedNote {
  const { data, body } = safeMatter(file.content)
  return {
    path: file.path,
    title: titleFromPath(file.path),
    folder: folderFromPath(file.path),
    tags: toStringList(data.tags),
    aliases: toStringList(data.aliases),
    updated: toDateString(data.updated),
    links: extractWikilinks(body),
  }
}

export function noteBody(content: string): string {
  return safeMatter(content).body
}

const key = (s: string) => s.trim().toLowerCase().replace(/\.md$/, '')

// Obsidian resolves [[Name]] by file name (or full path) case-insensitively,
// and also by alias.
export function buildGraph(
  notes: ParsedNote[],
  meta: { commitSha: string | null; repoUrl: string; updatedAt?: string }
): VaultGraph {
  const byKey = new Map<string, string>()
  for (const n of notes) {
    byKey.set(key(n.path), n.path)
    if (!byKey.has(key(n.title))) byKey.set(key(n.title), n.path)
  }
  for (const n of notes) {
    for (const a of n.aliases) if (!byKey.has(key(a))) byKey.set(key(a), n.path)
  }

  const nodes = new Map<string, VaultNode>()
  for (const n of notes) {
    nodes.set(n.path, {
      id: n.path,
      title: n.title,
      path: n.path,
      folder: n.folder,
      tags: n.tags,
      aliases: n.aliases,
      updated: n.updated,
      degree: 0,
      ghost: false,
    })
  }

  const seen = new Set<string>()
  const edges: VaultEdge[] = []
  for (const n of notes) {
    for (const link of n.links) {
      let target = byKey.get(key(link))
      if (!target) {
        const ghostId = `ghost:${key(link)}`
        if (!nodes.has(ghostId)) {
          nodes.set(ghostId, {
            id: ghostId,
            title: link.split('/').pop() ?? link,
            path: null,
            folder: 'ghost',
            tags: [],
            aliases: [],
            updated: null,
            degree: 0,
            ghost: true,
          })
        }
        target = ghostId
      }
      if (target === n.path) continue
      const pair = [n.path, target].sort().join('\u0000')
      if (seen.has(pair)) continue
      seen.add(pair)
      edges.push({ source: n.path, target })
      nodes.get(n.path)!.degree++
      nodes.get(target)!.degree++
    }
  }

  return {
    nodes: Array.from(nodes.values()).sort((a, b) => a.id.localeCompare(b.id)),
    edges,
    commitSha: meta.commitSha,
    repoUrl: meta.repoUrl,
    updatedAt: meta.updatedAt ?? new Date().toISOString(),
  }
}
