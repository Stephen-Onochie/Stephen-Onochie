import { describe, expect, it } from 'vitest'
import { isHiddenNonUS, isOutsideUS } from './location'

describe('isOutsideUS', () => {
  it.each([
    'Montreal, Canada', 'Montréal', 'Canada', 'Nisku, Canada', 'St-Bruno-de-Montarville, Canada', 'Hamilton, Canada',
    'Toronto, Canada, Vancouver, Canada', 'Markham, ON, Canada', 'Toronto, ON', 'Toronto, ON, CA', 'Waterloo, Ontario, CA',
    'Toronto, CA', 'Toronto ON', 'CAN-ON-Toronto', 'Remote - Canada', 'Remote in Canada', 'Taiwan', 'London, UK', 'London',
    'Sydney, New South Wales, Australia', 'Bangalore, IN', 'Berlin, DE', 'Mexico City, Mexico',
  ])('drops %s', l => expect(isOutsideUS(l)).toBe(true))

  it.each([
    null, '', 'N/A', 'Remote', 'SWE intern (undergrad)', 'Flexible - Any SpaceX Site (On-site)', 'Greater Richmond Region', 'SF', 'San Jose',
    'United States', 'Remote, United States', 'Remote, US', 'Remote, United States, Canada', 'Remote (US or Canada)', 'Toronto, Canada, New York, NY',
    'Spring, Texas, United States of...', 'San Diego, CA; Boxborough, MA; NJ,US +', 'Alpharetta-Georgia', 'CA-Menlo Park', 'Austin TX', 'Chicago, IL 60607',
    'Vancouver, WA', 'Dublin, CA', 'Dublin, OH', 'Paris, TX', 'London, KY', 'Hamilton Township, NJ', 'Amsterdam, New Hampshire, United States',
    'Ontario, CA', 'Peru, IN', 'Columbus, IN', 'Greater Indianapolis', 'Albuquerque, New Mexico', 'Mexico, MO', 'Wilmington, DE', 'Milwaukee, WI (Remote)',
    'Washington, DC (On-site)', 'California',
  ])('keeps %s', l => expect(isOutsideUS(l)).toBe(false))
})

describe('isHiddenNonUS', () => {
  const card = { stage: 'wishlist', created_via: 'ingestion', location: 'Toronto, Canada' } as const
  it('hides only untouched scan cards, and only while the switch is on', () => {
    expect(isHiddenNonUS(card, true)).toBe(true)
    expect(isHiddenNonUS(card, false)).toBe(false)
    expect(isHiddenNonUS({ ...card, stage: 'applied' }, true)).toBe(false)
    expect(isHiddenNonUS({ ...card, created_via: 'manual' }, true)).toBe(false)
  })
})
