import { describe, expect, it } from 'vitest'
import { CAST_FORMATS, COMIC_CAPTION_LIMIT, resolveCastFormat } from '@pagecast/core'

const opened = (stored: Parameters<typeof resolveCastFormat>[0]) => {
  const result = resolveCastFormat(stored)
  return result.supported ? result.format.id : `unsupported:${result.requested}`
}

describe('resolveCastFormat', () => {
  it('reads older Casts from content_type', () => {
    expect(opened({ contentType: 'cast' })).toBe('novel')
    expect(opened({ contentType: 'language_pack' })).toBe('language')
    expect(opened({})).toBe('novel')
  })

  it('prefers the stored Cast Format', () => {
    expect(opened({ castFormat: 'language', contentType: 'cast' })).toBe('language')
  })

  it('never opens a format it cannot handle as a novel', () => {
    expect(opened({ castFormat: 'comic' })).toBe('unsupported:comic')
    expect(opened({ castFormat: 'bedbook' })).toBe('unsupported:bedbook')
    expect(opened({ castFormat: 'toString' })).toBe('unsupported:toString')
    expect(opened({ castFormat: 'novel', formatVersion: 2 })).toBe('unsupported:novel')
  })
})

// Trial: one comic scene expressed through the shared contract, with no comic code outside it.
describe('comic scene trial', () => {
  const story = (sceneImage: string | undefined, text: string) => ({
    chapters: [{
      title: 'Chapter 1',
      scenes: [{
        title: 'The last streetlight',
        sceneImage,
        blocks: [{ type: 'dialogue' as const, text, formatData: { bubble: 'top-left' } }],
      }],
    }],
  })

  it('accepts a panel with an image and a short bubble', () => {
    expect(CAST_FORMATS.comic.validate(story('panel.png', 'Wait for me.'))).toEqual([])
  })

  it('reports a missing image and text that will not fit', () => {
    const issues = CAST_FORMATS.comic.validate(story(undefined, 'a'.repeat(COMIC_CAPTION_LIMIT + 1)))
    expect(issues).toHaveLength(2)
  })
})
