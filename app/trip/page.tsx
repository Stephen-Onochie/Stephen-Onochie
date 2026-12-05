import type { CSSProperties } from 'react'
import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import { ArrowDown, ArrowUpRight, Car, Gift, Plane, TriangleAlert } from 'lucide-react'
import TripEffects from '@/components/trip/TripEffects'
import { DESTINATIONS, TRIP, groupTotal, totals, usd, type Destination } from '@/lib/trip/data'
import './trip.css'

const TITLE = 'Christmas 2026: pick the trip'
const DESCRIPTION = 'Four warm places, one week, every cost added up. Scroll through and vote.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false, nocache: true },
  openGraph: { title: TITLE, description: DESCRIPTION, type: 'website' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0908',
}

const NAV_LABELS: Record<string, string> = {
  cancun: 'Cancún',
  'puerto-rico': 'P. Rico',
  california: 'Cali',
  miami: 'Miami',
}

const WRAP = 'mx-auto w-full max-w-5xl px-5 sm:px-8'

const accent = (color: string) => ({ '--accent': color }) as CSSProperties
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

const ranked = [...DESTINATIONS].sort((a, b) => totals(a).total - totals(b).total)

// One tall tile leaves a hole beside the last photo, so that photo goes full width.
function tileShape(d: Destination, i: number) {
  if (d.gallery[i].tall) return 'row-span-2 min-h-[320px] sm:min-h-[520px]'
  const oneTall = d.gallery.filter(g => g.tall).length === 1
  if (oneTall && i === d.gallery.length - 1) return 'col-span-2 aspect-[16/9]'
  return 'aspect-[4/3]'
}

function Meter({ total }: { total: number }) {
  return (
    <div className="trip-meter" role="img" aria-label={`${usd(total)} of the ${usd(TRIP.cap)} budget`}>
      <span style={{ width: `${Math.min(100, (total / TRIP.cap) * 100)}%` }} />
    </div>
  )
}

function Intro() {
  return (
    <header id="top" className="trip-hero">
      <div className="trip-hero-img">
        <Image src="/trip/intro.jpg" alt="Palm trees against a blue sky" fill priority sizes="100vw" />
      </div>
      <div className={`${WRAP} pb-10 pt-28 sm:pb-16`}>
        <p className="trip-label text-[color:var(--gold)]">
          {TRIP.dates} · {TRIP.travelers} of us · from Indy
        </p>
        <h1 className="trip-display mt-5 text-[clamp(3rem,13vw,7rem)]">
          Where are we waking up on <em className="text-[color:var(--gold)]">Christmas?</em>
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-[color:var(--dim)] sm:text-lg">
          Four warm places made the final cut. Each one below has the photos, a day-by-day plan and every cost added
          up for all five of us. Scroll through, then send your pick to the groupchat.
        </p>
        <ul className="mt-9 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {DESTINATIONS.map(d => (
            <li key={d.slug}>
              <a
                href={`#${d.slug}`}
                style={accent(d.accent)}
                className="block rounded-2xl border border-[color:var(--line)] bg-black/35 p-3.5 backdrop-blur-md transition-colors hover:border-[color:var(--accent)]"
              >
                <span className="trip-label text-[color:var(--accent)]">{d.number}</span>
                <span className="mt-1.5 block font-playfair text-lg font-bold leading-tight">{d.name}</span>
                <span className="trip-num mt-1 block text-sm text-[color:var(--dim)]">{usd(totals(d).total)}</span>
              </a>
            </li>
          ))}
        </ul>
        <a href="#glance" className="trip-label mt-9 inline-flex items-center gap-2 text-[color:var(--dim)]">
          <ArrowDown size={14} className="trip-bob" aria-hidden /> Start with the numbers
        </a>
      </div>
    </header>
  )
}

function Glance() {
  return (
    <section id="glance" className={`${WRAP} py-20 sm:py-28`}>
      <p data-reveal className="trip-label text-[color:var(--gold)]">
        At a glance
      </p>
      <h2 data-reveal className="trip-display mt-4 text-4xl sm:text-6xl">
        All four fit under {usd(TRIP.cap)}.
      </h2>
      <p data-reveal className="mt-5 max-w-2xl leading-relaxed text-[color:var(--dim)]">
        Totals cover flights, a 3-bedroom Airbnb, getting around, food, activities, fees and a 10% cushion for
        whatever we forgot. Cheapest first.
      </p>
      <ol className="mt-10 space-y-3">
        {ranked.map((d, i) => {
          const t = totals(d)
          return (
            <li key={d.slug} data-reveal style={{ ...accent(d.accent), ...delay(i * 90) }}>
              <a href={`#${d.slug}`} className="trip-card block p-5 transition-colors hover:border-[color:var(--accent)] sm:p-6">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="font-playfair text-2xl font-bold sm:text-3xl">{d.name}</h3>
                    <p className="mt-1 text-sm text-[color:var(--dim)]">{d.place}</p>
                  </div>
                  <div className="text-right">
                    <p className="trip-num text-2xl font-semibold sm:text-3xl">{usd(t.total)}</p>
                    <p className="trip-num mt-1 text-xs text-[color:var(--dim)]">{usd(t.perPerson)} each</p>
                  </div>
                </div>
                <div className="mt-4">
                  <Meter total={t.total} />
                </div>
                <p className="trip-label mt-3 flex justify-between text-[color:var(--faint)]">
                  <span className="text-[color:var(--accent)]">{usd(t.underCap)} under budget</span>
                  <span>{usd(TRIP.cap)} cap</span>
                </p>
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Chapter({ d }: { d: Destination }) {
  const t = totals(d)
  return (
    <article id={d.slug} data-chapter style={accent(d.accent)}>
      <header className="trip-hero">
        <div className="trip-hero-img">
          <Image src={d.hero} alt={d.heroAlt} fill sizes="100vw" />
        </div>
        <div className={`${WRAP} pb-10 pt-28 sm:pb-16`}>
          <p aria-hidden className="trip-ghost text-[clamp(6rem,30vw,15rem)]">
            {d.number}
          </p>
          <p className="trip-label mt-7 text-[color:var(--accent)]">{d.place}</p>
          <h2 className="trip-display mt-3 text-[clamp(3.2rem,15vw,8.5rem)]">{d.name}</h2>
          <p className="mt-5 max-w-xl text-lg leading-snug text-[color:var(--cream)] sm:text-2xl">{d.tagline}</p>
          <p className="trip-num mt-6 text-sm text-[color:var(--dim)]">
            <span className="text-2xl font-semibold text-[color:var(--cream)]">{usd(t.total)}</span> all in ·{' '}
            {usd(t.perPerson)} each
          </p>
        </div>
      </header>

      <div className={`${WRAP} pb-24 pt-10 sm:pb-32`}>
        <dl data-reveal className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--line)] sm:grid-cols-4">
          {d.facts.map(f => (
            <div key={f.label} className="bg-[color:var(--ink)] p-4">
              <dt className="trip-label text-[color:var(--faint)]">{f.label}</dt>
              <dd className="mt-2 text-[15px] font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>

        <section className="mt-16">
          <h3 data-reveal className="trip-label text-[color:var(--accent)]">
            Why this one
          </h3>
          <ul className="mt-5 space-y-4">
            {d.why.map((line, i) => (
              <li
                key={line}
                data-reveal
                style={delay(i * 80)}
                className="border-l-2 border-[color:var(--accent)] pl-4 font-playfair text-xl leading-snug sm:text-2xl"
              >
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16">
          <h3 data-reveal className="trip-label text-[color:var(--accent)]">
            The photo dump
          </h3>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3">
            {d.gallery.map((g, i) => (
              <figure
                key={g.src}
                data-reveal
                style={delay((i % 2) * 90)}
                className={`trip-tile ${tileShape(d, i)}`}
              >
                <Image src={g.src} alt={g.alt} fill sizes="(min-width: 1024px) 500px, 50vw" />
                <figcaption className="trip-label text-[color:var(--cream)]">{g.caption}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h3 data-reveal className="trip-label text-[color:var(--accent)]">
            The week
          </h3>
          <ol className="mt-5">
            {d.days.map((day, i) => (
              <li
                key={day.day}
                data-reveal
                style={delay(i * 50)}
                className="grid grid-cols-[4.5rem_1fr] gap-x-4 border-t border-[color:var(--line)] py-4"
              >
                <span className="trip-label pt-1 text-[color:var(--faint)]">{day.day}</span>
                <div>
                  <p className="font-playfair text-xl font-bold">{day.title}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-[color:var(--dim)]">{day.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p data-reveal className="mt-5 flex gap-3 rounded-2xl border border-[color:var(--line)] p-4 text-[15px] leading-relaxed">
            <Gift size={18} className="mt-0.5 shrink-0 text-[color:var(--accent)]" aria-hidden />
            <span>
              <span className="font-semibold">Christmas Day: </span>
              <span className="text-[color:var(--dim)]">{d.christmas}</span>
            </span>
          </p>
        </section>

        <section className="mt-16">
          <h3 data-reveal className="trip-label text-[color:var(--accent)]">
            Flights, beds and wheels
          </h3>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div data-reveal className="trip-card p-5">
              <p className="flex items-center gap-2 font-semibold">
                <Plane size={16} className="text-[color:var(--accent)]" aria-hidden />
                {d.flight.airline} · {d.flight.fare}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[color:var(--dim)]">
                <span className="trip-label mr-2 text-[color:var(--faint)]">Out</span>
                {d.flight.out}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--dim)]">
                <span className="trip-label mr-2 text-[color:var(--faint)]">Back</span>
                {d.flight.back}
              </p>
            </div>
            <div data-reveal style={delay(90)} className="trip-card p-5">
              <p className="flex items-center gap-2 font-semibold">
                <Car size={16} className="text-[color:var(--accent)]" aria-hidden />
                Getting around
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[color:var(--dim)]">{d.wheels}</p>
            </div>
            {d.stays.map((s, i) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                data-reveal
                style={delay(i * 90)}
                className="trip-card group block p-5 transition-colors hover:border-[color:var(--accent)]"
              >
                <p className="trip-label flex items-center justify-between text-[color:var(--accent)]">
                  {s.role}
                  <ArrowUpRight size={15} className="text-[color:var(--dim)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                </p>
                <p className="mt-2.5 font-playfair text-xl font-bold leading-tight">{s.name}</p>
                <p className="mt-1.5 text-sm text-[color:var(--dim)]">{s.where}</p>
                <p className="mt-1 text-sm text-[color:var(--dim)]">
                  {s.specs} · ★ {s.rating}
                </p>
                <p className="trip-num mt-3 text-sm">
                  {s.price} <span className="text-[color:var(--faint)]">· see it on Airbnb</span>
                </p>
              </a>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h3 data-reveal className="trip-label text-[color:var(--accent)]">
            Every dollar
          </h3>
          <div data-reveal className="trip-card mt-5 p-5 sm:p-7">
            {d.costs.map(g => (
              <div key={g.title} className="mb-7 last:mb-0">
                <div className="flex items-baseline justify-between pb-2">
                  <h4 className="font-playfair text-xl font-bold">{g.title}</h4>
                  <span className="trip-num text-[color:var(--dim)]">{usd(groupTotal(g))}</span>
                </div>
                {g.items.map(item => (
                  <div key={item.label} className="trip-row">
                    <div>
                      <p className="text-[15px]">
                        {item.label}
                        <span className="trip-tag" data-source={item.source}>
                          {item.source === 'live' ? 'Checked' : 'Estimate'}
                        </span>
                      </p>
                      {item.detail && <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--faint)]">{item.detail}</p>}
                    </div>
                    <p className="trip-num text-[15px]">{item.amount === 0 ? 'Free' : usd(item.amount)}</p>
                  </div>
                ))}
              </div>
            ))}
            <div className="trip-row">
              <p className="text-[15px]">Subtotal</p>
              <p className="trip-num text-[15px]">{usd(t.subtotal)}</p>
            </div>
            <div className="trip-row">
              <div>
                <p className="text-[15px]">10% cushion</p>
                <p className="mt-0.5 text-[13px] text-[color:var(--faint)]">Tips, snacks, price changes before we book</p>
              </div>
              <p className="trip-num text-[15px]">{usd(t.buffer)}</p>
            </div>
            <div className="mt-2 border-t-2 border-[color:var(--accent)] pt-5">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="trip-label text-[color:var(--accent)]">Total for all 5</p>
                  <p className="trip-num mt-1 text-xs text-[color:var(--dim)]">{usd(t.perPerson)} per person</p>
                </div>
                <p className="trip-num text-4xl font-semibold sm:text-5xl">{usd(t.total)}</p>
              </div>
              <div className="mt-5">
                <Meter total={t.total} />
              </div>
              <p className="trip-label mt-3 flex justify-between text-[color:var(--faint)]">
                <span className="text-[color:var(--accent)]">{usd(t.underCap)} under budget</span>
                <span>{usd(TRIP.cap)} cap</span>
              </p>
            </div>
          </div>
          <p data-reveal className="mt-4 text-sm leading-relaxed text-[color:var(--dim)]">
            <span className="font-semibold text-[color:var(--cream)]">Want it cheaper?</span> {d.flight.basicNote}{' '}
            That saves {usd(d.flight.basicSavings)}. Going carry-on only saves the bag fees too.
          </p>
        </section>

        <section className="mt-12">
          <h3 data-reveal className="trip-label flex items-center gap-2 text-[color:var(--dim)]">
            <TriangleAlert size={13} aria-hidden /> Know before you vote
          </h3>
          <ul data-reveal className="mt-4 space-y-2.5 text-[15px] leading-relaxed text-[color:var(--dim)]">
            {d.heads.map(h => (
              <li key={h} className="flex gap-3">
                <span aria-hidden className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-[color:var(--accent)]" />
                {h}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  )
}

function Decide() {
  const rows: { label: string; value: (d: Destination) => string }[] = [
    { label: 'Total for 5', value: d => usd(totals(d).total) },
    { label: 'Per person', value: d => usd(totals(d).perPerson) },
    { label: 'Flights', value: d => usd(d.costs[0].items[0].amount) },
    { label: 'Weather', value: d => d.facts[0].value },
    { label: 'Ocean', value: d => d.facts[1].value },
    { label: 'Travel day', value: d => d.facts[2].value },
    { label: 'Passport', value: d => d.facts[3].value },
  ]
  return (
    <section id="decide" data-chapter className="border-t border-[color:var(--line)]">
      <div className={`${WRAP} py-20 sm:py-28`}>
        <p data-reveal className="trip-label text-[color:var(--gold)]">
          Side by side
        </p>
        <h2 data-reveal className="trip-display mt-4 text-4xl sm:text-6xl">
          Now pick <em className="text-[color:var(--gold)]">one.</em>
        </h2>

        <div data-reveal className="-mx-5 mt-10 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
            <thead>
              <tr>
                <th className="w-28 pb-3" />
                {DESTINATIONS.map(d => (
                  <th key={d.slug} scope="col" className="pb-3 pr-3 align-bottom" style={accent(d.accent)}>
                    <span className="trip-label block text-[color:var(--accent)]">{d.number}</span>
                    <a href={`#${d.slug}`} className="mt-1 block font-playfair text-xl font-bold">
                      {d.name}
                    </a>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.label} className="border-t border-[color:var(--line)]">
                  <th scope="row" className="trip-label py-3.5 pr-3 font-normal text-[color:var(--faint)]">
                    {r.label}
                  </th>
                  {DESTINATIONS.map(d => (
                    <td key={d.slug} className="py-3.5 pr-3 text-[color:var(--cream)]">
                      {r.value(d)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="trip-label mt-3 text-[color:var(--faint)] sm:hidden">Swipe the table sideways →</p>

        <div data-reveal className="trip-card mt-12 p-6 sm:p-8">
          <h3 className="font-playfair text-2xl font-bold sm:text-3xl">How to vote</h3>
          <p className="mt-3 max-w-2xl leading-relaxed text-[color:var(--dim)]">
            Reply in the groupchat with your number: <strong className="text-[color:var(--cream)]">01</strong> Cancún,{' '}
            <strong className="text-[color:var(--cream)]">02</strong> Puerto Rico,{' '}
            <strong className="text-[color:var(--cream)]">03</strong> San Diego + LA or{' '}
            <strong className="text-[color:var(--cream)]">04</strong> Miami. Flights get booked {TRIP.bookBy}, and
            fares climb every day we wait.
          </p>
        </div>

        <div data-reveal className="mt-12 grid gap-8 text-sm leading-relaxed text-[color:var(--dim)] sm:grid-cols-2">
          <div>
            <h3 className="trip-label text-[color:var(--cream)]">Where the numbers come from</h3>
            <p className="mt-3">
              Anything tagged <span className="trip-tag !ml-0" data-source="live" style={accent('#e2c97e')}>Checked</span>{' '}
              is a real price pulled on {TRIP.pricedOn}: Google Flights for five seats on the exact flights listed,
              the Airbnb listing totals for our dates, Turo and rental totals, and posted ticket prices.
            </p>
            <p className="mt-3">
              Anything tagged <span className="trip-tag !ml-0">Estimate</span> is a best guess: taxes added at
              checkout, gas, parking, food and a few tours.
            </p>
          </div>
          <div>
            <h3 className="trip-label text-[color:var(--cream)]">The fine print</h3>
            <p className="mt-3">
              Airbnb and Turo totals are before tax, so tax is added as its own line. Prices move daily and the
              Airbnbs can be booked by someone else, so each trip has a backup. Nothing is booked yet.
            </p>
            <p className="mt-3">Weather is the typical late-December high and low.</p>
          </div>
        </div>
      </div>
      <footer className="border-t border-[color:var(--line)] py-8">
        <p className={`${WRAP} trip-label flex flex-wrap justify-between gap-3 text-[color:var(--faint)]`}>
          <span>Made for the family · prices as of {TRIP.pricedOn}</span>
          <span>Photos from Unsplash</span>
        </p>
      </footer>
    </section>
  )
}

export default function TripPage() {
  return (
    <main className="trip font-inter">
      <TripEffects />
      <nav className="trip-nav" aria-label="Trip options">
        {DESTINATIONS.map(d => (
          <a key={d.slug} href={`#${d.slug}`}>
            {NAV_LABELS[d.slug]}
          </a>
        ))}
        <a href="#decide">Vote</a>
      </nav>
      <Intro />
      <Glance />
      {DESTINATIONS.map(d => (
        <Chapter key={d.slug} d={d} />
      ))}
      <Decide />
    </main>
  )
}
