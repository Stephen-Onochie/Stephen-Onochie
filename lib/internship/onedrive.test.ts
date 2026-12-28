import { describe, expect, it } from 'vitest'
import { readTaskId } from './onedrive'

const ID = 'trig_01ABCDEFGHJKLMNOPQRSTUVW'

describe('readTaskId', () => {
  it('reads the id from a Fire URL, a task page or the bare id', () => {
    expect(readTaskId(`https://api.anthropic.com/v1/claude_code/routines/${ID}/fire`)).toBe(ID)
    expect(readTaskId(`https://claude.ai/code/routines/${ID}`)).toBe(ID)
    expect(readTaskId(ID)).toBe(ID)
  })
  it('refuses anything else', () => {
    expect(readTaskId('')).toBeNull()
    expect(readTaskId('https://claude.ai/code/routines')).toBeNull()
    expect(readTaskId('trig_01ABC DEF')).toBeNull()
  })
})
