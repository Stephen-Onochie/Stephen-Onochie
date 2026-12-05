// Family Christmas trip options for /trip. Every price lives here so a fare
// change is a one-line edit; totals are computed, never typed.

export const TRIP = {
  dates: 'Dec 22 – 28, 2026',
  nights: 6,
  travelers: 5,
  cap: 10000,
  pricedOn: 'Saturday, Dec 5',
  bookBy: 'Friday, Dec 11',
  foodPerPersonPerDay: 50,
  bufferRate: 0.1,
}

export type CostSource = 'live' | 'est'

export type CostItem = {
  label: string
  detail?: string
  amount: number
  source: CostSource
}

export type CostGroup = {
  title: string
  items: CostItem[]
}

export type Stay = {
  role: string
  name: string
  where: string
  specs: string
  rating: string
  price: string
  url: string
}

export type Destination = {
  slug: string
  number: string
  name: string
  place: string
  tagline: string
  accent: string
  hero: string
  heroAlt: string
  facts: { label: string; value: string }[]
  why: string[]
  gallery: { src: string; alt: string; caption: string; tall?: boolean }[]
  days: { day: string; title: string; text: string }[]
  flight: {
    airline: string
    fare: string
    out: string
    back: string
    basicSavings: number
    basicNote: string
  }
  stays: Stay[]
  wheels: string
  christmas: string
  heads: string[]
  costs: CostGroup[]
}

const food: CostItem = {
  label: 'Food',
  detail: `$${TRIP.foodPerPersonPerDay} per person per day, 6 days, with a kitchen for breakfasts`,
  amount: TRIP.foodPerPersonPerDay * TRIP.travelers * 6,
  source: 'est',
}

const indParking: CostItem = {
  label: 'IND economy lot',
  detail: '$9 a day, 7 days',
  amount: 63,
  source: 'live',
}

export const DESTINATIONS: Destination[] = [
  {
    slug: 'cancun',
    number: '01',
    name: 'Cancún',
    place: 'Riviera Maya, Mexico',
    tagline: 'Ruins on a cliff, swimming holes in the jungle, and water that looks edited.',
    accent: '#42D6C8',
    hero: '/trip/cancun-hero.jpg',
    heroAlt: 'Aerial view of a white-sand beach and turquoise water along the Cancún hotel zone',
    facts: [
      { label: 'Late December', value: '82° / 68°' },
      { label: 'Ocean', value: '79°, swimmable' },
      { label: 'Door to beach', value: '8 hr, 1 stop' },
      { label: 'Passport', value: 'Required' },
    ],
    why: [
      'The only pick that is a real trip abroad, and it still costs less than California.',
      'Three different backdrops in one week: Mayan ruins, jungle cenotes, Caribbean beach.',
      'The cheapest place to sleep on the list by a wide margin.',
    ],
    gallery: [
      { src: '/trip/cancun-1.jpg', alt: 'Tulum ruins on a rocky cliff above the sea', caption: 'Tulum ruins' },
      { src: '/trip/cancun-2.jpg', alt: 'Swimmers in a turquoise cenote under a cave roof', caption: 'Cenote swim', tall: true },
      { src: '/trip/cancun-3.jpg', alt: 'Stone temple above a turquoise bay at Tulum', caption: 'El Castillo' },
      { src: '/trip/cancun-4.jpg', alt: 'Palm trees against an orange sunset on the beach', caption: 'Playa sunsets' },
    ],
    days: [
      { day: 'Tue 22', title: 'Land and unwind', text: 'Touch down at 4:11 PM, private van to Playa del Carmen, tacos on 5th Avenue.' },
      { day: 'Wed 23', title: 'Tulum', text: 'Clifftop ruins first thing, then the beach right below them.' },
      { day: 'Thu 24', title: 'Cenote day', text: 'Swim in two jungle cenotes, then Christmas Eve dinner in town.' },
      { day: 'Fri 25', title: 'Christmas on the sand', text: 'Slow morning, rooftop pool, beach all afternoon.' },
      { day: 'Sat 26', title: 'Chichén Itzá', text: 'Day tour to one of the New Seven Wonders, with a cenote stop on the way back.' },
      { day: 'Sun 27', title: 'Free day', text: 'Beach clubs, souvenir run, last sunset.' },
      { day: 'Mon 28', title: 'Home', text: 'Van at 11 AM, wheels up 2:32 PM, back in Indy at 10:48 PM.' },
    ],
    flight: {
      airline: 'American',
      fare: 'Main Cabin',
      out: 'Tue Dec 22 · 8:02 AM → 4:11 PM · via Charlotte',
      back: 'Mon Dec 28 · 2:32 PM → 10:48 PM · via Charlotte',
      basicSavings: 650,
      basicNote: 'Basic Economy is $2,466 for all five, but seats are assigned at random and tickets cannot be changed.',
    },
    stays: [
      {
        role: 'Top pick',
        name: '3 Bedrooms · Pool · Terrace',
        where: 'Condo in Playa del Carmen',
        specs: '3 bedrooms · 6 beds · 2.5 baths',
        rating: '4.88 (102 reviews)',
        price: '$641 for 6 nights',
        url: 'https://www.airbnb.com/rooms/598640516538284994?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
      {
        role: 'Backup',
        name: 'Condo with beach access',
        where: 'Condo in Playa del Carmen',
        specs: '3 bedrooms · 7 beds · 3 baths',
        rating: '5.0 (21 reviews)',
        price: '$938 for 6 nights',
        url: 'https://www.airbnb.com/rooms/699501362496233479?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
    ],
    wheels: 'No rental car. A private van from the airport, then taxis, colectivos and ADO buses. Driving here is more hassle than it saves.',
    christmas: 'Beaches, cenotes and most restaurants in Playa run as normal on the 25th.',
    heads: [
      'Everyone needs a valid passport.',
      'Mexico charges each visitor a Visitax of about $16; pay it on the official site, not at an airport kiosk.',
      'No nonstop on these dates, so it is a full travel day each way.',
    ],
    costs: [
      {
        title: 'Getting there',
        items: [
          { label: 'Flights for 5', detail: 'American, Main Cabin, seats together', amount: 3116, source: 'live' },
          { label: '2 checked bags', detail: '$100 each round trip; a carry-on each is free', amount: 200, source: 'live' },
          indParking,
        ],
      },
      {
        title: 'Staying',
        items: [
          { label: 'Airbnb, 6 nights', detail: '3-bedroom condo with pool', amount: 641, source: 'live' },
          { label: 'Lodging tax', detail: 'About 19% in Quintana Roo', amount: 122, source: 'est' },
        ],
      },
      {
        title: 'Getting around',
        items: [
          { label: 'Airport van, round trip', detail: 'Private van, Cancún airport to Playa', amount: 160, source: 'est' },
          { label: 'Taxis, colectivos, buses', detail: 'Including the bus to Tulum', amount: 180, source: 'est' },
        ],
      },
      {
        title: 'Eating and doing',
        items: [
          food,
          { label: 'Tulum ruins', detail: '265 pesos each, about $15', amount: 75, source: 'live' },
          { label: 'Two cenotes', detail: 'About $12 each per person', amount: 120, source: 'est' },
          { label: 'Chichén Itzá day tour', detail: 'Group tour with transport, about $75 each', amount: 375, source: 'est' },
          { label: 'Visitax', detail: 'State visitor fee, about $16 each', amount: 80, source: 'live' },
        ],
      },
    ],
  },
  {
    slug: 'puerto-rico',
    number: '02',
    name: 'Puerto Rico',
    place: 'San Juan and the east coast',
    tagline: 'A 500-year-old city in candy colors, a rainforest, and a bay that glows at night.',
    accent: '#FF9466',
    hero: '/trip/pr-hero.jpg',
    heroAlt: 'Colorful houses stacked along the shoreline of Old San Juan',
    facts: [
      { label: 'Late December', value: '83° / 72°' },
      { label: 'Ocean', value: '80°, swimmable' },
      { label: 'Door to beach', value: '8 hr, 1 stop' },
      { label: 'Passport', value: 'Not needed' },
    ],
    why: [
      'Feels like another country, with no passport, no currency swap and no phone plan change.',
      'Christmas is the biggest season of the year here, with music and food everywhere.',
      'An easy trip home: back in Indy by 5:38 PM on the 28th.',
    ],
    gallery: [
      { src: '/trip/pr-1.jpg', alt: 'Narrow cobblestone street between pastel buildings in Old San Juan', caption: 'Old San Juan', tall: true },
      { src: '/trip/pr-2.jpg', alt: 'Waterfall dropping into a green pool in the rainforest', caption: 'El Yunque', tall: true },
      { src: '/trip/pr-3.jpg', alt: 'Palm tree leaning over a beach with blue water', caption: 'East coast' },
      { src: '/trip/pr-4.jpg', alt: 'Old stone fort walls above the water in San Juan', caption: 'The city walls' },
    ],
    days: [
      { day: 'Tue 22', title: 'Land and beach', text: 'Arrive 2:16 PM, pick up the car, sunset on Isla Verde beach.' },
      { day: 'Wed 23', title: 'Old San Juan', text: 'El Morro fort, blue cobblestone streets, and every colored door on the island.' },
      { day: 'Thu 24', title: 'El Yunque', text: 'Rainforest waterfalls in the morning, beach kiosks at Luquillo, then Nochebuena dinner.' },
      { day: 'Fri 25', title: 'Christmas on the sand', text: 'Beach day at Isla Verde or Condado.' },
      { day: 'Sat 26', title: 'Fajardo', text: 'Seven Seas beach by day, kayak the glowing bio bay after dark.' },
      { day: 'Sun 27', title: 'Piñones', text: 'Boardwalk, street food, one last Old San Juan sunset.' },
      { day: 'Mon 28', title: 'Home', text: 'Wheels up 11:41 AM, back in Indy at 5:38 PM.' },
    ],
    flight: {
      airline: 'American',
      fare: 'Main Cabin',
      out: 'Tue Dec 22 · 5:15 AM → 2:16 PM · via Miami',
      back: 'Mon Dec 28 · 11:41 AM → 5:38 PM · via Miami',
      basicSavings: 500,
      basicNote: 'Basic Economy is $3,295 for all five, but seats are assigned at random and tickets cannot be changed.',
    },
    stays: [
      {
        role: 'Top pick',
        name: 'Casa Blanca',
        where: 'Home in Carolina, near Isla Verde',
        specs: '3 bedrooms · 3 beds · 1 bath',
        rating: '4.9 (69 reviews)',
        price: '$1,030 for 6 nights',
        url: 'https://www.airbnb.com/rooms/975634487970342504?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
      {
        role: 'Backup',
        name: 'Home near the airport',
        where: 'Home in Carolina',
        specs: '3 bedrooms · 3 beds · 1 bath',
        rating: '4.91 (81 reviews)',
        price: '$1,140 for 6 nights',
        url: 'https://www.airbnb.com/rooms/1392022577103830966?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
    ],
    wheels: 'A regular rental car from the airport. Turo does not operate in Puerto Rico and every minivan is already gone for Christmas week, so this is a 5-seat sedan: carry-ons only, and it will be snug.',
    christmas: 'Beaches are open on the 25th. El Morro and El Yunque keep holiday hours, so those sit on other days.',
    heads: [
      'The most expensive flights of the four.',
      'Both homes in budget have one bathroom for five people.',
      'El Yunque can require a timed-entry reservation; check recreation.gov before the trip.',
    ],
    costs: [
      {
        title: 'Getting there',
        items: [
          { label: 'Flights for 5', detail: 'American, Main Cabin, seats together', amount: 3795, source: 'live' },
          { label: '2 checked bags', detail: '$100 each round trip; a carry-on each is free', amount: 200, source: 'live' },
          indParking,
        ],
      },
      {
        title: 'Staying',
        items: [
          { label: 'Airbnb, 6 nights', detail: '3-bedroom home near Isla Verde', amount: 1030, source: 'live' },
          { label: 'Lodging tax', detail: 'About 7% in Puerto Rico', amount: 72, source: 'est' },
        ],
      },
      {
        title: 'Getting around',
        items: [
          { label: 'Rental car, 6 days', detail: 'Intermediate sedan from the airport', amount: 827, source: 'live' },
          { label: 'Gas and parking', detail: 'Including Old San Juan garages', amount: 120, source: 'est' },
        ],
      },
      {
        title: 'Eating and doing',
        items: [
          food,
          { label: 'Bio bay night kayak', detail: '$67 each in Fajardo', amount: 335, source: 'live' },
          { label: 'El Morro fort', detail: 'About $10 each', amount: 50, source: 'est' },
          { label: 'El Yunque entry', detail: 'Free, or a small reservation fee per car', amount: 2, source: 'est' },
        ],
      },
    ],
  },
  {
    slug: 'california',
    number: '03',
    name: 'San Diego + LA',
    place: 'Southern California',
    tagline: 'Two cities, one coast: sea lions and sunset cliffs, then palm trees and the Hollywood sign.',
    accent: '#FF7F9B',
    hero: '/trip/ca-hero.jpg',
    heroAlt: 'Tall palm trees lining a Los Angeles street under a pink sunset',
    facts: [
      { label: 'Late December', value: '66° / 49°' },
      { label: 'Ocean', value: '59°, too cold' },
      { label: 'Door to coast', value: '7 hr, 1 stop' },
      { label: 'Passport', value: 'Not needed' },
    ],
    why: [
      'The most variety per day: zoo, aircraft carrier, coves, observatory, piers.',
      'Lands at 9:55 AM, so the first day is a full day.',
      'The one everybody already has a list for.',
    ],
    gallery: [
      { src: '/trip/ca-1.jpg', alt: 'Turquoise water and sandstone at La Jolla Cove', caption: 'La Jolla Cove' },
      { src: '/trip/ca-4.jpg', alt: 'Golden sea cliffs dropping into the Pacific at sunset', caption: 'Sunset Cliffs', tall: true },
      { src: '/trip/ca-2.jpg', alt: 'Griffith Observatory above the lights of Los Angeles at dusk', caption: 'Griffith' },
      { src: '/trip/ca-3.jpg', alt: 'Santa Monica Pier ferris wheel lit up at twilight', caption: 'Santa Monica' },
    ],
    days: [
      { day: 'Tue 22', title: 'Land and drive south', text: 'Arrive LAX 9:55 AM, pick up the SUV, coast road to San Diego, sunset at Sunset Cliffs.' },
      { day: 'Wed 23', title: 'San Diego Zoo', text: 'A full day at the zoo and Balboa Park.' },
      { day: 'Thu 24', title: 'La Jolla and the Midway', text: 'Sea lions at the cove, the aircraft carrier museum, Christmas Eve in Little Italy.' },
      { day: 'Fri 25', title: 'Christmas up the coast', text: 'Slow morning, drive to LA with beach stops, Santa Monica Pier at sunset.' },
      { day: 'Sat 26', title: 'Hollywood', text: 'Griffith Observatory, the sign, the Walk of Fame, Melrose murals.' },
      { day: 'Sun 27', title: 'Venice and Malibu', text: 'Venice boardwalk and canals, then El Matador beach for golden hour.' },
      { day: 'Mon 28', title: 'Home', text: 'Wheels up 9:45 AM, back in Indy at 6:35 PM.' },
    ],
    flight: {
      airline: 'Southwest',
      fare: 'Choice',
      out: 'Tue Dec 22 · 6:10 AM → 9:55 AM · via Denver',
      back: 'Mon Dec 28 · 9:45 AM → 6:35 PM · via Las Vegas',
      basicSavings: 500,
      basicNote: 'Basic is $2,712 for all five, but seats are assigned at check-in and tickets cannot be changed.',
    },
    stays: [
      {
        role: 'San Diego, 3 nights',
        name: 'Casa Raven',
        where: 'Home 4 miles from the beach and downtown',
        specs: '3 bedrooms · 5 beds · 1 bath',
        rating: '4.92 (153 reviews)',
        price: '$886 for 3 nights',
        url: 'https://www.airbnb.com/rooms/1203674590654438270?check_in=2026-12-22&check_out=2026-12-25&adults=5',
      },
      {
        role: 'Los Angeles, 3 nights',
        name: 'LA home near SoFi and LAX',
        where: 'Home in Los Angeles',
        specs: '3 bedrooms · 3 beds · 2 baths',
        rating: '4.94 (72 reviews)',
        price: '$1,164 for 3 nights',
        url: 'https://www.airbnb.com/rooms/1128471840334522738?check_in=2026-12-25&check_out=2026-12-28&adults=5',
      },
    ],
    wheels: 'A Kia Telluride from Turo, picked up at LAX. Eight seats, so there is room for bags on the drive to San Diego and back.',
    christmas: 'The zoo is open every day of the year. The Midway is closed on the 25th, which is why that day is the coast drive.',
    heads: [
      'A light-jacket Christmas, not a swimsuit one.',
      'The total lands just under the $10,000 cap with almost no slack.',
      'Two Airbnbs means packing up once mid-trip.',
    ],
    costs: [
      {
        title: 'Getting there',
        items: [
          { label: 'Flights for 5', detail: 'Southwest, Choice fare, seats together', amount: 3212, source: 'live' },
          { label: '2 checked bags', detail: '$90 each round trip; a carry-on each is free', amount: 180, source: 'live' },
          indParking,
        ],
      },
      {
        title: 'Staying',
        items: [
          { label: 'San Diego Airbnb, 3 nights', detail: '3-bedroom home', amount: 886, source: 'live' },
          { label: 'Los Angeles Airbnb, 3 nights', detail: '3-bedroom home', amount: 1164, source: 'live' },
          { label: 'Lodging tax', detail: 'About 12% in San Diego, 14% in LA', amount: 269, source: 'est' },
        ],
      },
      {
        title: 'Getting around',
        items: [
          { label: 'Turo SUV, 6 days', detail: '2025 Kia Telluride, 8 seats, at LAX', amount: 601, source: 'live' },
          { label: 'Turo protection and tax', detail: 'Standard plan plus sales tax', amount: 240, source: 'est' },
          { label: 'Gas and parking', detail: 'About 500 miles, plus beach and city lots', amount: 260, source: 'est' },
        ],
      },
      {
        title: 'Eating and doing',
        items: [
          food,
          { label: 'San Diego Zoo', detail: '$78 each plus a $2 fee', amount: 400, source: 'live' },
          { label: 'USS Midway', detail: '$39 each', amount: 195, source: 'live' },
          { label: 'Griffith, La Jolla, piers, Venice', detail: 'Free', amount: 0, source: 'live' },
        ],
      },
    ],
  },
  {
    slug: 'miami',
    number: '04',
    name: 'Miami',
    place: 'South Florida and the Keys',
    tagline: 'Pastel hotels, lifeguard towers in every color, and a highway that runs across the ocean.',
    accent: '#FF7AC6',
    hero: '/trip/miami-hero.jpg',
    heroAlt: 'Aerial view of Miami Beach at dusk with the skyline behind it',
    facts: [
      { label: 'Late December', value: '77° / 62°' },
      { label: 'Ocean', value: '75°, swimmable' },
      { label: 'Door to beach', value: '6 hr, 1 stop' },
      { label: 'Passport', value: 'Not needed' },
    ],
    why: [
      'Flights for all five cost less than half of any other option.',
      'The cheapest total, with over $3,000 left under the cap.',
      'Properly warm, and the shortest travel day.',
    ],
    gallery: [
      { src: '/trip/miami-1.jpg', alt: 'Art deco hotels with neon signs along Ocean Drive', caption: 'Ocean Drive' },
      { src: '/trip/miami-2.jpg', alt: 'Pink and yellow lifeguard tower on white sand', caption: 'South Beach', tall: true },
      { src: '/trip/miami-3.jpg', alt: 'Highway bridge crossing open turquoise water in the Florida Keys', caption: 'The Keys' },
      { src: '/trip/miami-4.jpg', alt: 'Turquoise water and umbrellas on Miami Beach', caption: 'Miami Beach' },
    ],
    days: [
      { day: 'Tue 22', title: 'Land and stroll', text: 'Arrive 12:40 PM, pick up the SUV, Ocean Drive and South Beach before dinner.' },
      { day: 'Wed 23', title: 'Everglades', text: 'Airboat ride with alligators, then Cuban food on Calle Ocho.' },
      { day: 'Thu 24', title: 'Vizcaya and Wynwood', text: 'Bayfront gardens, a neighborhood of murals, Nochebuena dinner.' },
      { day: 'Fri 25', title: 'Christmas on the sand', text: 'Beach day at South Pointe.' },
      { day: 'Sat 26', title: 'The Keys', text: 'Drive the Overseas Highway to Key Largo and Islamorada.' },
      { day: 'Sun 27', title: 'Free day', text: 'More beach, Bayside, one last sunset.' },
      { day: 'Mon 28', title: 'Home', text: 'Early one: wheels up 6:55 AM, back in Indy at 11:30 AM.' },
    ],
    flight: {
      airline: 'Southwest',
      fare: 'Choice',
      out: 'Tue Dec 22 · 6:50 AM → 12:40 PM · via Nashville',
      back: 'Mon Dec 28 · 6:55 AM → 11:30 AM · via Orlando',
      basicSavings: 451,
      basicNote: 'Basic is $882 for all five, but seats are assigned at check-in and tickets cannot be changed.',
    },
    stays: [
      {
        role: 'Top pick',
        name: '3BR Biscayne home',
        where: 'Home near the Miami Design District',
        specs: '3 bedrooms · 4 beds · 1 bath',
        rating: '4.88 (17 reviews)',
        price: '$1,623 for 6 nights',
        url: 'https://www.airbnb.com/rooms/1725328059942628739?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
      {
        role: 'Backup',
        name: 'Second Miami home',
        where: 'Home in Miami',
        specs: '3 bedrooms',
        rating: '4.95 (37 reviews)',
        price: '$2,220 for 6 nights',
        url: 'https://www.airbnb.com/rooms/1614136609380557825?check_in=2026-12-22&check_out=2026-12-28&adults=5',
      },
    ],
    wheels: 'A 7-seat Volkswagen Tiguan from Turo, picked up at Miami airport.',
    christmas: 'The beach never closes. Vizcaya and most museums shut on the 25th, so it is a beach day.',
    heads: [
      'The return flight leaves at 6:55 AM, so the 28th starts around 4.',
      'Christmas week is peak season, so the Airbnb costs more than double the one in Cancún.',
      'The house in budget has one bathroom.',
    ],
    costs: [
      {
        title: 'Getting there',
        items: [
          { label: 'Flights for 5', detail: 'Southwest, Choice fare, seats together', amount: 1333, source: 'live' },
          { label: '2 checked bags', detail: '$90 each round trip; a carry-on each is free', amount: 180, source: 'live' },
          indParking,
        ],
      },
      {
        title: 'Staying',
        items: [
          { label: 'Airbnb, 6 nights', detail: '3-bedroom home', amount: 1623, source: 'live' },
          { label: 'Lodging tax', detail: 'About 13% in Miami', amount: 211, source: 'est' },
        ],
      },
      {
        title: 'Getting around',
        items: [
          { label: 'Turo SUV, 6 days', detail: '2022 VW Tiguan, 7 seats, at MIA', amount: 466, source: 'live' },
          { label: 'Turo protection and tax', detail: 'Standard plan plus sales tax', amount: 187, source: 'est' },
          { label: 'Gas and parking', detail: 'Keys drive plus Miami Beach garages', amount: 240, source: 'est' },
        ],
      },
      {
        title: 'Eating and doing',
        items: [
          food,
          { label: 'Everglades airboat', detail: 'About $35 each', amount: 175, source: 'est' },
          { label: 'Vizcaya gardens', detail: 'About $25 each', amount: 125, source: 'est' },
          { label: 'Wynwood Walls', detail: 'About $12 each', amount: 60, source: 'est' },
        ],
      },
    ],
  },
]

export type Totals = {
  subtotal: number
  buffer: number
  total: number
  perPerson: number
  underCap: number
  liveShare: number
}

export function totals(d: Destination): Totals {
  const items = d.costs.flatMap(g => g.items)
  const subtotal = items.reduce((sum, i) => sum + i.amount, 0)
  const live = items.filter(i => i.source === 'live').reduce((sum, i) => sum + i.amount, 0)
  const buffer = Math.round(subtotal * TRIP.bufferRate)
  const total = subtotal + buffer
  return {
    subtotal,
    buffer,
    total,
    perPerson: Math.round(total / TRIP.travelers),
    underCap: TRIP.cap - total,
    liveShare: Math.round((live / subtotal) * 100),
  }
}

export function groupTotal(g: CostGroup): number {
  return g.items.reduce((sum, i) => sum + i.amount, 0)
}

export const usd = (n: number) => `$${n.toLocaleString('en-US')}`
