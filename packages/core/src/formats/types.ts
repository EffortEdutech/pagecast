import type { BlockType } from '../content'

export type CastFormatId = 'novel' | 'language' | 'comic'

/** The parts of a Story that format rules look at. Both apps' Story types satisfy it. */
export interface FormatBlock {
  type: BlockType
  text?: string
  language?: string
  characterId?: string
  formatData?: Record<string, unknown>
}

export interface FormatScene {
  title: string
  sceneImage?: string
  formatData?: Record<string, unknown>
  blocks: FormatBlock[]
}

export interface FormatStory {
  languages?: { source?: { code?: string }; target?: { code?: string } }
  level?: string
  practiceMode?: string
  characters?: { id: string; name?: string; language?: string }[]
  chapters: { title: string; scenes: FormatScene[] }[]
}

export interface FormatIssue {
  /** "Chapter/Scene", or empty for a problem with the whole Cast. */
  scene: string
  message: string
}

export interface CastFormat {
  id: CastFormatId
  /** Highest `format_version` this build understands. */
  version: number
  label: string
  /** 'planned' formats are defined but cannot be opened yet. */
  status: 'available' | 'planned'
  blockTypes: readonly BlockType[]
  media: { sceneImage: 'required' | 'optional'; blockAudio: 'required' | 'optional' }
  /** Format-specific publish rules. */
  validate(story: FormatStory): FormatIssue[]
}
