import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Story } from '@/types'
import { formatPublishIssues } from './publishIssues'
import { concatenatePageCastFiles, formatParsedImportAsPageCastText, parseText, validateParsedImport } from './textParser'

const dir = path.resolve(__dirname, '../../../../.casts/en-zh-greetings-a1/script')

describe('Language pack', () => {
  it('imports the en to zh pack, whose blocks name narrators by display name', () => {
    const files = fs.readdirSync(dir).map(name => ({ name, text: fs.readFileSync(path.join(dir, name), 'utf8') }))
    const parsed = parseText(concatenatePageCastFiles(files).combinedText, 'pagecast')
    expect(validateParsedImport(parsed)).toEqual([])
    const again = parseText(formatParsedImportAsPageCastText(parsed), 'pagecast')
    expect(validateParsedImport(again)).toEqual([])
    expect(again.stats).toEqual(parsed.stats)
  })

  it('reads L1 and L2 as the source and target languages', () => {
    const parsed = parseText(['::PAGECAST_LANGUAGE_PACK', 'PackType: language_learning', 'L1: id', 'L2: en', '::',
      '# CHAPTER 1: A', '## SCENE 1: B', '[NARRATION | language=id]', 'Halo.'].join('\n'), 'pagecast')
    expect(parsed.meta).toMatchObject({ sourceLanguage: 'id', targetLanguage: 'en', language: 'id-en' })
  })

  it('only blocks publishing for problems that affect the lesson', () => {
    const story = (block: object) => ({
      castFormat: 'language', languages: { source: { code: 'en' }, target: { code: 'zh' } }, level: 'A1',
      practiceMode: 'pause_and_speak', characters: [{ id: 'c1', name: 'Narrator Chinese', language: 'zh' }],
      chapters: [{ title: 'C', scenes: [{ title: 'S', blocks: [block] }] }],
    }) as unknown as Story
    expect(formatPublishIssues(story({ type: 'narration', text: 'x', characterId: 'narrator_zh', language: 'zh' }))).toEqual([])
    expect(formatPublishIssues(story({ type: 'narration', text: 'x', characterId: 'c1' }))).toEqual([])
    expect(formatPublishIssues(story({ type: 'narration', text: 'x' }))).toEqual(['C/S: spoken narration block is missing language.'])
  })
})
