import { describe, expect, it } from 'vitest'
import { toContentType } from '@pagecast/core'

describe('toContentType', () => {
  it('keeps language packs', () => {
    expect(toContentType('language_pack')).toBe('language_pack')
  })

  it('treats missing or unknown values as ordinary Casts', () => {
    expect([toContentType(null), toContentType(undefined), toContentType('comic')]).toEqual(['cast', 'cast', 'cast'])
  })
})
