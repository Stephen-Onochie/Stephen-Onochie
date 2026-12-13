import { createAdminClient } from '@/lib/supabase/admin'
import type { VaultTokenStatus } from '@/types/compute-node'

export const VAULT_OWNER = 'Stephen-Onochie'
export const VAULT_REPO = 'obsidian-knowledge-vault'
export const VAULT_BRANCH = 'main'
export const VAULT_REPO_URL = `https://github.com/${VAULT_OWNER}/${VAULT_REPO}`

interface StoredToken {
  token: string
  hint: string | null
  saved_at: string | null
}

async function readStored(): Promise<StoredToken | null> {
  const { data, error } = await createAdminClient().rpc('compute_node_vault_token_get')
  if (error) return null
  const row = (Array.isArray(data) ? data[0] : data) as StoredToken | undefined
  return row?.token ? row : null
}

// The token saved in the Settings tab wins; GITHUB_VAULT_TOKEN is the fallback.
export async function resolveVaultToken(): Promise<{ token: string; source: 'settings' | 'env' } | null> {
  const stored = await readStored()
  if (stored) return { token: stored.token, source: 'settings' }
  const env = process.env.GITHUB_VAULT_TOKEN?.trim()
  return env ? { token: env, source: 'env' } : null
}

export async function vaultTokenStatus(): Promise<VaultTokenStatus> {
  const stored = await readStored()
  if (stored) {
    return { configured: true, source: 'settings', hint: stored.hint, savedAt: stored.saved_at }
  }
  const env = process.env.GITHUB_VAULT_TOKEN?.trim()
  if (env) return { configured: true, source: 'env', hint: env.slice(-4), savedAt: null }
  return { configured: false, source: null, hint: null, savedAt: null }
}

export async function saveVaultToken(token: string): Promise<void> {
  const { error } = await createAdminClient().rpc('compute_node_vault_token_set', { p_token: token })
  if (error) throw new Error(error.message)
}

export async function clearVaultToken(): Promise<void> {
  const { error } = await createAdminClient().rpc('compute_node_vault_token_clear')
  if (error) throw new Error(error.message)
}

export function looksLikeGithubToken(token: string): boolean {
  return /^(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})$/.test(token)
}
