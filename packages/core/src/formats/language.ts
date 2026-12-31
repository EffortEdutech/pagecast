import type { CastFormat } from './types'

export const language: CastFormat = {
  id: 'language',
  version: 1,
  label: 'Language',
  status: 'available',
  blockTypes: ['narration', 'dialogue', 'thought', 'quote', 'pause', 'sfx'],
  media: { sceneImage: 'optional', blockAudio: 'optional' },
  // Language Pack rules move here from the Studio importer in step 3.
  validate: () => [],
}
