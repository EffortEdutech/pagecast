import type { CastFormat } from './types'

export const novel: CastFormat = {
  id: 'novel',
  version: 1,
  label: 'Novel',
  status: 'available',
  blockTypes: ['narration', 'dialogue', 'thought', 'quote', 'pause', 'sfx'],
  media: { sceneImage: 'optional', blockAudio: 'optional' },
  // Today's publish checks stay where they are in Creator Studio.
  validate: () => [],
}
