import { describe, expect, it } from 'vitest'
import { cleanHomeUrl, toDevices } from './home'

describe('cleanHomeUrl', () => {
  it('keeps only the origin of a public https address', () => {
    expect(cleanHomeUrl(' https://abc.ui.nabu.casa/lovelace/0 ')).toBe('https://abc.ui.nabu.casa')
  })
  it.each(['http://abc.ui.nabu.casa', 'https://homeassistant.local:8123', 'https://192.168.1.20:8123', 'https://localhost', 'https://[::1]', 'nope'])(
    'refuses %s',
    url => expect(() => cleanHomeUrl(url)).toThrow()
  )
})

describe('toDevices', () => {
  it('keeps controllable devices that are reachable', () => {
    const s = (entity_id: string, state: string, friendly_name?: string) => ({ entity_id, state, attributes: { friendly_name } })
    expect(
      toDevices([
        s('sensor.temp', '71'), s('scene.rest', '2026-12-01T00:00:00', 'Rest'), s('switch.fan', 'off', 'Box fan'),
        s('light.leds', 'on', 'LED strip'), s('light.dead', 'unavailable'),
      ]).map(d => [d.id, d.on])
    ).toEqual([['light.leds', true], ['switch.fan', false], ['scene.rest', false]])
  })
})
