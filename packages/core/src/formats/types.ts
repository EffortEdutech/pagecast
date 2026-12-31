import type { BlockType } from '../content'

export type CastFormatId = 'novel' | 'language' | 'comic'

/** The parts of a Story that format rules look at. Both apps' Story types satisfy it. */
export interface FormatBlock {
  type: BlockType
  text?: string
  formatData?: Record<string, unknown>
}

export interface FormatScene {
  title: string
  sceneImage?: string
  formatData?: Record<string, unknown>
  blocks: FormatBlock[]
}

export interface FormatStory {
  chapters: { title: string; scenes: FormatScene[] }[]
}

export interface FormatIssue {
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
