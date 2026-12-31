export type BlockType = 'narration' | 'dialogue' | 'thought' | 'quote' | 'pause' | 'sfx'

export type ContentType = 'cast' | 'language_pack'
export type LanguagePackPracticeMode = 'pause_and_speak'

export interface ContentLanguage {
  code: string
  label?: string
}

export interface ContentLanguages {
  source?: ContentLanguage
  target?: ContentLanguage
}

export interface LanguagePackLearning {
  role?: 'model' | 'translation' | 'instruction' | 'prompt' | 'answer' | 'review'
  pairedBlockId?: string
  practice?: 'listen' | 'repeat' | 'speak' | 'learner_turn' | 'recall'
  register?: 'casual' | 'neutral' | 'polite' | 'formal'
  phraseId?: string
}

/** Reads the stored `books.content_type` value. Missing or unrecognised values are ordinary Casts. */
export function toContentType(value: string | null | undefined): ContentType {
  return value === 'language_pack' ? 'language_pack' : 'cast'
}
