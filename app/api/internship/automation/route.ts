import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  DEFAULT_PROMPT,
  MAX_PROMPT_CHARS,
  RUN_LOG_LIMIT,
  bootstrapPrompt,
  generateKey,
} from '@/lib/internship/automation'

export const dynamic = 'force-dynamic'

// Owner-only backing API for the tracker's Automation tab. The tables are
// service-role only, so this checks the signed-in owner and then reads/writes
// with the admin client.
async function requireOwner(): Promise<string | NextResponse> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const allowedEmail = process.env.ALLOWED_EMAIL
  if (allowedEmail && user.email !== allowedEmail) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }
  return user.id
}

async function readState(userId: string) {
  const admin = createAdminClient()
  const [auto, runs] = await Promise.all([
    admin
      .from('internship_automation')
      .select('prompt, prompt_previous, key_hint, key_created_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    admin
      .from('internship_ingest_runs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(RUN_LOG_LIMIT),
  ])
  if (auto.error) throw new Error(auto.error.message)
  if (runs.error) throw new Error(runs.error.message)
  return {
    prompt: auto.data?.prompt?.trim() ? auto.data.prompt : DEFAULT_PROMPT,
    is_default: !auto.data?.prompt?.trim(),
    prompt_previous: auto.data?.prompt_previous ?? null,
    prompt_updated_at: auto.data?.prompt ? auto.data.updated_at : null,
    default_prompt: DEFAULT_PROMPT,
    key_hint: auto.data?.key_hint ?? null,
    key_created_at: auto.data?.key_created_at ?? null,
    legacy_secret_active: !!process.env.INGEST_SECRET,
    runs: runs.data ?? [],
  }
}

export async function GET() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    return NextResponse.json(await readState(owner))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}

// Save the prompt. The version it replaces is kept for one-step undo.
export async function PUT(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner

  let body: { prompt?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt) return NextResponse.json({ error: 'Prompt is empty' }, { status: 400 })
  if (prompt.length > MAX_PROMPT_CHARS) {
    return NextResponse.json({ error: `Prompt is over ${MAX_PROMPT_CHARS} characters` }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: current } = await admin
    .from('internship_automation')
    .select('prompt')
    .eq('user_id', owner)
    .maybeSingle()
  const before = current?.prompt?.trim() ? current.prompt : DEFAULT_PROMPT
  if (before !== prompt) {
    const { error } = await admin.from('internship_automation').upsert(
      { user_id: owner, prompt, prompt_previous: before, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json(await readState(owner))
}

// Generate a new routine key. Only its hash is stored, so this response is the
// one time the key (and the bootstrap prompt carrying it) can be read.
export async function POST() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner

  const { key, hash, hint } = generateKey()
  const now = new Date().toISOString()
  const { error } = await createAdminClient()
    .from('internship_automation')
    .upsert({ user_id: owner, key_hash: hash, key_hint: hint, key_created_at: now }, { onConflict: 'user_id' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ...(await readState(owner)), key, bootstrap_prompt: bootstrapPrompt(key) })
}
