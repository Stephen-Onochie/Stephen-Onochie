// Pure access rules, safe in middleware (edge) and route handlers.

interface AccessUser {
  id: string
  email?: string | null
  factors?: { status: string }[] | null
}

/** Denies when neither ALLOWED_EMAIL nor HEALTH_USER_ID (the owner's uid) is configured. */
export function isOwner(user: AccessUser | null | undefined): boolean {
  if (!user) return false
  const email = process.env.ALLOWED_EMAIL?.trim().toLowerCase()
  if (email) return user.email?.toLowerCase() === email
  const id = process.env.HEALTH_USER_ID?.trim()
  return !!id && user.id === id
}

function assuranceLevel(accessToken: string | null | undefined): string | null {
  try {
    const payload = accessToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).aal ?? null
  } catch {
    return null
  }
}

/**
 * True once an authenticator is enrolled and this session hasn't passed it.
 * Only call with a token that getUser() has just validated: this reads the
 * claim without checking the signature.
 */
export function needsSecondFactor(user: AccessUser, accessToken: string | null | undefined): boolean {
  return !!user.factors?.some(f => f.status === 'verified') && assuranceLevel(accessToken) !== 'aal2'
}

/** A same-site path to land on after sign-in, or the fallback. */
export function safeNextPath(next: string | null | undefined, fallback = '/apps'): string {
  if (!next || !next.startsWith('/')) return fallback
  try {
    const base = 'https://site.invalid'
    const url = new URL(next, base)
    if (url.origin !== base || url.pathname.startsWith('//')) return fallback
    return url.pathname + url.search
  } catch {
    return fallback
  }
}
