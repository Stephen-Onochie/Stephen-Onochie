import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ANALYTICS_RANGES, buildSiteAnalyticsReport, type AnalyticsRange } from '@/lib/site-analytics/report'
import { ownerSession } from '@/lib/auth/owner'

export const dynamic = 'force-dynamic'

// Owner-only. Click events and traffic snapshots have RLS with no policies, so
// they're read with the service-role client after the session check below.
export async function GET(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response

  const rangeParam = new URL(request.url).searchParams.get('range') as AnalyticsRange | null
  const range: AnalyticsRange = rangeParam && ANALYTICS_RANGES.includes(rangeParam) ? rangeParam : '7d'

  const report = await buildSiteAnalyticsReport(createAdminClient(), range)
  return NextResponse.json(report)
}
