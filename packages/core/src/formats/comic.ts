import type { CastFormat, FormatIssue } from './types'

/** Longest text that fits one caption or bubble. A starting value, to tune in step 4. */
export const COMIC_CAPTION_LIMIT = 180

export const comic: CastFormat = {
  id: 'comic',
  version: 1,
  label: 'Comic',
  status: 'planned',
  blockTypes: ['narration', 'dialogue', 'thought', 'pause', 'sfx'],
  media: { sceneImage: 'required', blockAudio: 'optional' },
  validate(story) {
    const issues: FormatIssue[] = []
    for (const chapter of story.chapters) {
      for (const scene of chapter.scenes) {
        const where = `${chapter.title} / ${scene.title}`
        if (!scene.sceneImage) issues.push({ scene: where, message: 'Panel has no image.' })
        for (const block of scene.blocks) {
          if (!comic.blockTypes.includes(block.type)) {
            issues.push({ scene: where, message: `Comic does not use ${block.type} blocks.` })
          } else if ((block.text?.length ?? 0) > COMIC_CAPTION_LIMIT) {
            issues.push({ scene: where, message: `Text is longer than ${COMIC_CAPTION_LIMIT} characters.` })
          }
        }
      }
    }
    return issues
  },
}
