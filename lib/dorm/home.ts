import { createAdminClient } from '@/lib/supabase/admin'

// Server side of the dorm's smart home: a thin client for Home Assistant's REST
// API. The address and token are stored encrypted in Supabase Vault.

export interface HomeConfig {
  url: string
  token: string
}

export interface HomeDevice {
  id: string
  name: string
  kind: 'light' | 'switch' | 'fan' | 'cover' | 'media_player' | 'scene' | 'script'
  on: boolean
}

const TOGGLES = ['light', 'switch', 'fan', 'cover', 'media_player'] as const
const RUNS = ['scene', 'script'] as const
const KINDS: readonly string[] = [...TOGGLES, ...RUNS]
const TIMEOUT_MS = 8000

export class HomeError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message)
  }
}

// The site runs in the cloud, so a homeassistant.local or 192.168.x address can
// never work; say so instead of timing out.
export function cleanHomeUrl(raw: string): string {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new HomeError('That is not a web address.', 400)
  }
  if (url.protocol !== 'https:') throw new HomeError('Use the https:// address.', 400)
  if (/(^localhost$|\.local$|^\d{1,3}(\.\d{1,3}){3}$|^\[)/i.test(url.hostname)) {
    throw new HomeError('That address only works on your own network. Use your public one (Nabu Casa, Tailscale Funnel or a Cloudflare tunnel).', 400)
  }
  return url.origin
}

export async function readHomeConfig(): Promise<HomeConfig | null> {
  const { data, error } = await createAdminClient().rpc('home_assistant_config_get')
  if (error) throw new HomeError(error.message, 500)
  return data ? (JSON.parse(data as string) as HomeConfig) : null
}

export async function saveHomeConfig(config: HomeConfig): Promise<void> {
  const { error } = await createAdminClient().rpc('home_assistant_config_set', { p_config: JSON.stringify(config) })
  if (error) throw new HomeError(error.message, 500)
}

async function call(config: HomeConfig, path: string, body?: unknown): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(`${config.url}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new HomeError('Home Assistant didn’t answer. Is it on and reachable from outside your network?')
  }
  if (res.status === 401) throw new HomeError('Home Assistant rejected the token. Create a new long-lived access token.')
  if (!res.ok) throw new HomeError(`Home Assistant returned ${res.status}.`)
  return res.json()
}

interface HaState {
  entity_id: string
  state: string
  attributes: { friendly_name?: string }
}

export function toDevices(states: HaState[]): HomeDevice[] {
  return states
    .flatMap(s => {
      const kind = s.entity_id.split('.')[0]
      if (!KINDS.includes(kind) || s.state === 'unavailable') return []
      return [{
        id: s.entity_id,
        name: s.attributes.friendly_name ?? s.entity_id,
        kind: kind as HomeDevice['kind'],
        on: !['off', 'closed', 'unknown', 'standby', 'idle'].includes(s.state) && kind !== 'scene',
      }]
    })
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.name.localeCompare(b.name))
}

export async function listDevices(config: HomeConfig): Promise<HomeDevice[]> {
  return toDevices((await call(config, 'states')) as HaState[])
}

export async function activate(config: HomeConfig, id: string): Promise<void> {
  const [kind, name] = id.split('.')
  if (!KINDS.includes(kind) || !/^[a-z0-9_]+$/.test(name ?? '')) throw new HomeError('Unknown device.', 400)
  const service = (RUNS as readonly string[]).includes(kind) ? 'turn_on' : 'toggle'
  await call(config, `services/${kind}/${service}`, { entity_id: id })
}
