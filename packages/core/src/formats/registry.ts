import { comic } from './comic'
import { language } from './language'
import { novel } from './novel'
import type { CastFormat, CastFormatId } from './types'

export const CAST_FORMATS: Record<CastFormatId, CastFormat> = { novel, language, comic }

export function formatIssueText(issue: { scene: string; message: string }): string {
  return issue.scene ? `${issue.scene}: ${issue.message}` : issue.message
}

export interface StoredFormat {
  castFormat?: string | null
  formatVersion?: number | null
  contentType?: string | null
}

export type FormatResolution =
  | { supported: true; format: CastFormat }
  | { supported: false; requested: string }

/**
 * Decides which format opens a Cast. Casts saved before `cast_format` existed are read from
 * `content_type`. A format this build cannot open is reported, never treated as a novel.
 */
export function resolveCastFormat(stored: StoredFormat): FormatResolution {
  const requested = stored.castFormat || (stored.contentType === 'language_pack' ? 'language' : 'novel')
  const format = Object.prototype.hasOwnProperty.call(CAST_FORMATS, requested)
    ? CAST_FORMATS[requested as CastFormatId]
    : undefined
  if (!format || format.status !== 'available' || (stored.formatVersion ?? 1) > format.version) {
    return { supported: false, requested }
  }
  return { supported: true, format }
}
