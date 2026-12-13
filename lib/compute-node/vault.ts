import { unstable_cache } from 'next/cache'
import type { VaultGraph, VaultNoteResponse } from '@/types/compute-node'
import { buildGraph, isVaultNotePath, noteBody, parseNote, titleFromPath, type ParsedNote } from './parse'
import { VAULT_BRANCH, VAULT_OWNER, VAULT_REPO, VAULT_REPO_URL, resolveVaultToken } from './token'

const API = `https://api.github.com/repos/${VAULT_OWNER}/${VAULT_REPO}`
const MAX_NOTE_BYTES = 200_000
const CONCURRENCY = 8

export class VaultError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

interface TreeEntry {
  path: string
  type: string
  sha: string
  size?: number
}

async function gh(token: string, url: string, accept = 'application/vnd.github+json'): Promise<Response> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'stephenonochie.com-compute-node',
    },
    cache: 'no-store',
  })
  if (res.status === 401) throw new VaultError('The GitHub vault token is missing or expired. Update it in Settings.', 502)
  if (res.status === 403 || res.status === 404) {
    throw new VaultError('The GitHub vault token cannot read the vault repo. Check it has Contents: read on obsidian-knowledge-vault.', 502)
  }
  if (!res.ok) throw new VaultError(`GitHub returned ${res.status}`, 502)
  return res
}

async function requireToken(): Promise<string> {
  const resolved = await resolveVaultToken()
  if (!resolved) throw new VaultError('No GitHub vault token yet. Add one in the Settings tab.', 409)
  return resolved.token
}

async function loadTree(token: string): Promise<{ commitSha: string; entries: TreeEntry[] }> {
  const ref = await (await gh(token, `${API}/commits/${VAULT_BRANCH}`)).json()
  const commitSha: string = ref.sha
  const tree = await (await gh(token, `${API}/git/trees/${commitSha}?recursive=1`)).json()
  const entries = (tree.tree as TreeEntry[]).filter(
    e => e.type === 'blob' && isVaultNotePath(e.path) && (e.size ?? 0) <= MAX_NOTE_BYTES
  )
  return { commitSha, entries }
}

// Blob SHAs are content hashes, so a cached blob never goes stale: only notes
// edited since the last load are fetched again.
const cachedBlob = (sha: string) =>
  unstable_cache(
    async () => {
      const token = await requireToken()
      return (await gh(token, `${API}/git/blobs/${sha}`, 'application/vnd.github.raw+json')).text()
    },
    ['compute-node-blob', sha],
    { revalidate: false }
  )()

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

export async function getVaultGraph(): Promise<VaultGraph> {
  const token = await requireToken()
  const { commitSha, entries } = await loadTree(token)
  const notes: ParsedNote[] = await mapLimit(entries, CONCURRENCY, async e =>
    parseNote({ path: e.path, content: await cachedBlob(e.sha) })
  )
  return buildGraph(notes, { commitSha, repoUrl: VAULT_REPO_URL })
}

export async function getVaultNote(path: string): Promise<VaultNoteResponse> {
  const token = await requireToken()
  const { entries } = await loadTree(token)
  const entry = entries.find(e => e.path === path)
  if (!entry) throw new VaultError('Note not found', 404)
  const content = await cachedBlob(entry.sha)
  const parsed = parseNote({ path, content })
  return {
    path,
    title: titleFromPath(path),
    markdown: noteBody(content),
    tags: parsed.tags,
    updated: parsed.updated,
    htmlUrl: `${VAULT_REPO_URL}/blob/${VAULT_BRANCH}/${path.split('/').map(encodeURIComponent).join('/')}`,
  }
}

export async function testVaultToken(token: string): Promise<{ notes: number; commitSha: string }> {
  const { commitSha, entries } = await loadTree(token)
  return { notes: entries.length, commitSha }
}
