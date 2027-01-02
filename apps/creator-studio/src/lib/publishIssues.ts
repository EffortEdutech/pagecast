import { CAST_FORMATS, formatIssueText, resolveCastFormat } from '@pagecast/core'
import type { Story } from '@/types'

/** Problems with this Cast's format that must be fixed before publishing. */
export function formatPublishIssues(story: Story): string[] {
  const resolved = resolveCastFormat(story)
  if (!resolved.supported) return [`Cast Format "${resolved.requested}" cannot be published yet.`]
  if (resolved.format.id !== 'language') return resolved.format.validate(story).map(formatIssueText)

  // Saved blocks may still carry the name written in the script, which does not affect playback.
  // Check language only against cast members that can be identified. A block without its own
  // language is read in its cast member's language, so it counts.
  const cast = new Map(story.characters.map(c => [c.id, c.language]))
  const chapters = story.chapters.map(chapter => ({
    ...chapter,
    scenes: chapter.scenes.map(scene => ({
      ...scene,
      blocks: scene.blocks.map(block => {
        const id = 'characterId' in block ? block.characterId : undefined
        const known = id !== undefined && cast.has(id)
        const spoken = known && cast.get(id) !== 'multi' ? cast.get(id) : undefined
        return { ...block, characterId: known ? id : undefined, language: block.language ?? spoken }
      }),
    })),
  }))
  return CAST_FORMATS.language.validate({ ...story, chapters }).map(formatIssueText)
}
