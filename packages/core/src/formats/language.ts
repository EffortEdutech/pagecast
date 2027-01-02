import type { CastFormat, FormatIssue } from './types'

// Scripts name a cast member by ID or by display name, with spaces, "_" or "-".
const castKey = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, '_')

export const language: CastFormat = {
  id: 'language',
  version: 1,
  label: 'Language',
  status: 'available',
  blockTypes: ['narration', 'dialogue', 'thought', 'quote', 'pause', 'sfx'],
  media: { sceneImage: 'optional', blockAudio: 'optional' },
  validate(story) {
    const issues: FormatIssue[] = []
    const book = (message: string) => issues.push({ scene: '', message })
    if (!story.languages?.source?.code) book('Language Pack is missing SourceLanguage.')
    if (!story.languages?.target?.code) book('Language Pack is missing TargetLanguage.')
    if (!story.level) book('Language Pack is missing Level.')
    if (!story.practiceMode) book('Language Pack is missing PracticeMode.')

    const cast = new Map((story.characters ?? []).flatMap(member =>
      [member.id, member.name].filter((v): v is string => !!v).map(v => [castKey(v), member] as const)))
    for (const chapter of story.chapters) {
      for (const scene of chapter.scenes) {
        const where = `${chapter.title}/${scene.title}`
        const add = (message: string) => issues.push({ scene: where, message })
        for (const block of scene.blocks) {
          if (block.type === 'pause' || block.type === 'sfx') continue
          if (!block.language) add(`spoken ${block.type} block is missing language.`)
          if (!block.characterId) continue
          const member = cast.get(castKey(block.characterId))
          if (!member) add(`block target "${block.characterId}" is not declared in CAST.`)
          else if (member.language && block.language && member.language !== 'multi' && member.language !== block.language) {
            add(`block language "${block.language}" does not match cast language "${member.language}" for "${block.characterId}".`)
          }
        }
      }
    }
    return issues
  },
}
