import type { Metadata } from 'next'
import PortfolioShell from '@/components/portfolio/PortfolioShell'
import WishlistBoard from '@/components/wishlist/WishlistBoard'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  WISHLIST_CATEGORIES,
  WISHLIST_ITEMS,
  WISHLIST_SIZES,
  WISHLIST_YEAR,
} from '@/lib/wishlist/items'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `Stephen's Christmas List ${WISHLIST_YEAR}`,
  description: 'Gift ideas for Stephen.',
  robots: { index: false, follow: false, nocache: true },
}

async function getClaimedIds(): Promise<string[]> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return []
  const { data } = await createAdminClient().from('wishlist_claims').select('item_id')
  return (data ?? []).map(row => row.item_id as string)
}

export default async function WishlistPage() {
  const claimed = await getClaimedIds()

  return (
    <PortfolioShell>
      <main id="main" className="mx-auto max-w-[640px] px-5 pb-20">
        <header className="pt-10 pb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-pf-accent-text">
            Christmas {WISHLIST_YEAR}
          </p>
          <h1 className="mt-2 font-display uppercase leading-[0.9] text-pf-text text-[clamp(3rem,14vw,4.5rem)]">
            Stephen&rsquo;s Wishlist
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-pf-muted">
            Thank you! When you buy something, tap <strong className="text-pf-text">I bought this</strong>{' '}
            so nobody doubles up. It only marks the item as taken. Stephen can&rsquo;t see who bought it.
          </p>

          {WISHLIST_SIZES.length > 0 && (
            <dl className="mt-5 grid grid-cols-2 gap-2">
              {WISHLIST_SIZES.map(s => (
                <div key={s.label} className="rounded-md border border-pf-line px-3 py-2">
                  <dt className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-pf-faint">{s.label}</dt>
                  <dd className="text-[15px] text-pf-text">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>

        <WishlistBoard categories={WISHLIST_CATEGORIES} items={WISHLIST_ITEMS} initialClaimed={claimed} />
      </main>
    </PortfolioShell>
  )
}
