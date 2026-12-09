// Shared OpenRouter chat call with model fallback. Server-only.
// OpenRouter retires models (a 404 "no provider serves this model"), and one
// stale OPENROUTER_MODEL env var used to break every AI feature at once.

const CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions'

/** Tried, in order, after whatever the caller prefers. */
export const FALLBACK_MODELS = ['google/gemini-3.5-flash-lite', 'openai/gpt-4o-mini']

// Per warm instance, so a retired model costs one wasted request, not one per call.
const retired = new Set<string>()

/** POSTs a chat completion, trying `preferred` models then FALLBACK_MODELS.
 *  Only a 404 moves on to the next model; every other response (ok or not) is
 *  returned as-is so real errors surface unchanged. */
export async function openRouterChat(
  apiKey: string,
  body: Record<string, unknown>,
  preferred: (string | undefined)[] = []
): Promise<Response> {
  const all = Array.from(new Set([...preferred, ...FALLBACK_MODELS].filter((m): m is string => !!m?.trim())))
  const live = all.filter(m => !retired.has(m))
  const models = live.length ? live : all
  let res!: Response
  for (const model of models) {
    res = await fetch(CHAT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, model }),
    })
    if (res.status !== 404) return res
    retired.add(model)
  }
  return res
}
