import { describe, expect, it } from 'vitest'
import { buildTimeLabel, clampBuildDays, postingWants } from './project-ideas'

describe('build time', () => {
  it('stays between a day and five weeks', () => {
    expect([clampBuildDays(0.2), clampBuildDays(90), clampBuildDays(NaN)]).toEqual([1, 35, 7])
    expect([buildTimeLabel(1), buildTimeLabel(5), buildTimeLabel(7), buildTimeLabel(35)]).toEqual(['1 day', '5 days', '1 week', '5 weeks'])
  })
})

describe('postingWants', () => {
  it('needs two of the skills, as whole words', () => {
    expect(postingWants('Terraform, AWS and C++.', ['AWS', 'Terraform', 'SIEM'])).toBe(true)
    expect(postingWants('We use laws and AWS', ['AWS', 'Terraform'])).toBe(false)
    expect(postingWants('Anything', [])).toBe(false)
  })
})
