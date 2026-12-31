import { NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { PROJECTS_TAG } from '@/lib/portfolio/projects'
import { ownerSession } from '@/lib/auth/owner'

// Public View calls this after any project save so the homepage cards and
// /work pages update now instead of on the hourly ISR refresh.
export async function POST() {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response

  revalidateTag(PROJECTS_TAG)
  revalidatePath('/')
  revalidatePath('/work/[slug]', 'page')
  revalidatePath('/sitemap.xml')
  return NextResponse.json({ ok: true })
}
