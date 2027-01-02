'use client'
import { useState, useEffect } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { formatPublishIssues } from '@/lib/publishIssues'
import { resolveCastFormat } from '@pagecast/core'
import { useStudioStore } from '@/store/studioStore'
import { useEditor } from '@/hooks/useEditor'
import { BlockItem } from '@/components/editor/BlockItem'
import { AddBlockMenu } from '@/components/editor/AddBlockMenu'
import { SceneAtmospherePanel } from '@/components/editor/SceneAtmospherePanel'
import { TextImportModal } from '@/components/editor/TextImportModal'
import type { ImportDestination } from '@/components/editor/TextImportModal'
import { Header } from '@/components/layout/Header'
import { BookSettingsPanel } from '@/components/editor/BookSettingsPanel'
import { GenerateAllModal } from '@/components/editor/GenerateAllModal'
import { GenerateAllImagesModal } from '@/components/editor/GenerateAllImagesModal'
import {
  Plus, ChevronRight, ChevronDown, Settings2, Eye,
  BookOpen, Layers, Save, FileText,
  ArrowLeft, Trash2, Edit3, Check, X, Film, Loader2, ArrowUp, ArrowDown, Wand2, ImagePlus
} from 'lucide-react'
import { clsx } from 'clsx'
import { v4 as uuid } from 'uuid'
import type { StoryBlock, BlockType, Chapter, Scene } from '@/types'
import type { ParsedImport } from '@/lib/textParser'
import { autoCreateMissingCast, buildCharacterNameMap, resolveBlockCharacter } from '@/lib/importPipeline'
import {
  EMPTY_BOOK_RIGHTS,
  createPublishAttestation,
  fetchBookRights,
  saveBookRights,
  validateBookCompliance,
  type BookRights,
} from '@/lib/supabase/compliance'

// ─── Inline editable title ────────────────────────────────────────────────────

function InlineEdit({ value, onSave, className }: { value: string; onSave: (v: string) => void; className?: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  if (editing) {
    return (
      <span className="flex min-w-0 flex-1 items-center gap-1" onClick={e => e.stopPropagation()}>
        <input
          autoFocus
          className="input min-w-0 flex-1 text-sm py-1 px-2"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { onSave(draft); setEditing(false) } if (e.key === 'Escape') setEditing(false) }}
        />
        <button type="button" onClick={() => { onSave(draft); setEditing(false) }} className="shrink-0 text-success p-0.5"><Check size={13} /></button>
        <button type="button" onClick={() => setEditing(false)} className="shrink-0 text-danger p-0.5"><X size={13} /></button>
      </span>
    )
  }
  return (
    <span className={clsx('cursor-pointer hover:text-accent transition-colors group flex items-center gap-1', className)} onClick={() => setEditing(true)}>
      {value}
      <Edit3 size={11} className="opacity-0 group-hover:opacity-60 transition-opacity" />
    </span>
  )
}

function ChapterInsertDialog({
  chapters,
  activeChapterId,
  onAdd,
  onClose,
}: {
  chapters: Chapter[]
  activeChapterId: string | null
  onAdd: (title: string, index: number) => Promise<void>
  onClose: () => void
}) {
  const activeIndex = chapters.findIndex(ch => ch.id === activeChapterId)
  const defaultIndex = chapters.length === 0 ? 0 : Math.max(0, activeIndex) + 1
  const [title, setTitle] = useState(`Chapter ${chapters.length + 1}`)
  const [position, setPosition] = useState(String(defaultIndex))
  const [saving, setSaving] = useState(false)
  const options = chapters.length === 0
    ? [{ label: 'At beginning', index: 0 }]
    : [
        { label: 'At beginning', index: 0 },
        ...chapters.flatMap((chapter, idx) => [
          { label: `Before ${chapter.title}`, index: idx },
          { label: `After ${chapter.title}`, index: idx + 1 },
        ]),
        { label: 'At end', index: chapters.length },
      ]

  const handleAdd = async () => {
    if (!title.trim()) return
    setSaving(true)
    await onAdd(title.trim(), Number(position))
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center">
      <div className="card-elevated max-h-[92dvh] w-full max-w-sm space-y-4 overflow-y-auto p-5">
        <div>
          <h3 className="text-text-primary font-semibold">Add chapter</h3>
          <p className="text-text-muted text-xs mt-1">Choose where this chapter should be inserted.</p>
        </div>
        <input
          className="input text-sm"
          value={title}
          onChange={e => setTitle(e.target.value)}
          autoFocus
          placeholder="Chapter title"
        />
        <select className="input text-sm" value={position} onChange={e => setPosition(e.target.value)}>
          {options.map((option, idx) => (
            <option key={`${option.label}-${idx}`} value={option.index}>{option.label}</option>
          ))}
        </select>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button className="btn-secondary text-sm" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary text-sm min-w-24 justify-center" onClick={handleAdd} disabled={saving || !title.trim()}>
            {saving ? <><Loader2 size={13} className="animate-spin" /> Adding</> : 'Add chapter'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Studio Page ─────────────────────────────────────────────────────────

export default function StudioPage() {
  const { bookId } = useParams<{ bookId: string }>()
  const router = useRouter()
  const store = useStudioStore()
  const editor = useEditor(bookId)
  const story = editor.story ?? store.stories.find(s => s.id === bookId)

  const [activeChapterId, setActiveChapterId] = useState<string | null>(null)
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null)
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set())
  const [rightPanel, setRightPanel] = useState<'scene' | 'block' | null>('scene')
  const [saved, setSaved] = useState(false)
  const [showImport,    setShowImport]    = useState(false)
  const [showGenerateAll, setShowGenerateAll] = useState(false)
  const [showGenerateAllImages, setShowGenerateAllImages] = useState(false)
  const [showSettings, setShowSettings]   = useState(false)
  const [showPublishQA, setShowPublishQA] = useState(false)
  const [showComplianceGate, setShowComplianceGate] = useState(false)
  const [complianceIssues, setComplianceIssues] = useState<string[]>([])
  const [bookRights, setBookRights] = useState<BookRights>({ ...EMPTY_BOOK_RIGHTS, bookId })
  const [publishing, setPublishing] = useState(false)
  const [showChapterInsert, setShowChapterInsert] = useState(false)
  const [chaptersWidth, setChaptersWidth] = useState(260)

  useEffect(() => {
    if (story?.chapters.length && !activeChapterId) {
      const firstChapter = story.chapters[0]
      setActiveChapterId(firstChapter.id)
      setExpandedChapters(new Set([firstChapter.id]))
      if (firstChapter.scenes.length) {
        setActiveSceneId(firstChapter.scenes[0].id)
      }
    }
  }, [story, activeChapterId])

  useEffect(() => {
    let cancelled = false
    fetchBookRights(bookId).then(rights => {
      if (cancelled) return
      setBookRights(rights ?? { ...EMPTY_BOOK_RIGHTS, bookId })
    })
    return () => { cancelled = true }
  }, [bookId])

  if (!story) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-3">
          <BookOpen size={40} className="text-text-muted mx-auto" />
          <p className="text-text-secondary">Story not found.</p>
          <button className="btn-primary" onClick={() => router.push('/dashboard')}>
            <ArrowLeft size={14} /> Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  if (!editor.contentReady) {
    return (
      <div className="flex-1 flex items-center justify-center bg-bg-primary">
        <div className="flex items-center gap-2 text-text-muted text-sm">
          <Loader2 size={16} className="animate-spin text-accent" />
          Loading story content...
        </div>
      </div>
    )
  }

  // A second editor arrives with Comic in step 4. Until then, do not edit what we cannot open.
  if (!resolveCastFormat(story).supported) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-text-secondary">This Cast needs a newer version of Creator Studio.</p>
          <button className="btn-primary" onClick={() => router.push('/dashboard')}>
            <ArrowLeft size={14} /> Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  const activeChapter = story.chapters.find(c => c.id === activeChapterId)
  const activeScene = activeChapter?.scenes.find(s => s.id === activeSceneId)

  // ── Handlers ──

  const handleAddChapter = async (title = `Chapter ${story.chapters.length + 1}`, insertIndex?: number) => {
    const ch = await editor.addChapter(title, insertIndex)
    if (!ch) return
    setActiveChapterId(ch.id)
    setExpandedChapters(prev => new Set(Array.from(prev).concat(ch.id)))
    setShowChapterInsert(false)
  }

  const handleAddScene = async (chapterId: string) => {
    const chapter = story.chapters.find(c => c.id === chapterId)
    const sc = await editor.addScene(chapterId, `Beat ${(chapter?.scenes.length ?? 0) + 1}`)
    if (sc) setActiveSceneId(sc.id)
  }

  const handleAddBlock = async (type: BlockType, insertIndex?: number) => {
    if (!activeChapterId || !activeSceneId) return
    const id = uuid()
    const defaultChar = story.characters.find(c => c.role === 'character')?.id ?? story.characters[0]?.id ?? ''
    let block: StoryBlock
    switch (type) {
      case 'narration': block = { id, type: 'narration', text: '' }; break
      case 'dialogue': block = { id, type: 'dialogue', characterId: defaultChar, text: '', emotion: 'neutral' }; break
      case 'thought':  block = { id, type: 'thought',  characterId: defaultChar, text: '' }; break
      case 'quote':    block = { id, type: 'quote',    text: '', style: 'default' }; break
      case 'pause':    block = { id, type: 'pause',    duration: 2 }; break
      case 'sfx':      block = { id, type: 'sfx',      sfxFile: '', label: '' }; break
    }
    await editor.addBlock(activeChapterId, activeSceneId, block, insertIndex)
  }

  const handleMoveBlock = async (fromIndex: number, direction: -1 | 1) => {
    if (!activeChapterId || !activeSceneId || !activeScene) return
    const toIndex = fromIndex + direction
    if (toIndex < 0 || toIndex >= activeScene.blocks.length) return
    const blocks = [...activeScene.blocks]
    const [moved] = blocks.splice(fromIndex, 1)
    blocks.splice(toIndex, 0, moved)
    await editor.reorderBlocks(activeChapterId, activeSceneId, blocks)
  }

  const handleMoveChapter = async (chapterIndex: number, direction: -1 | 1) => {
    const toIndex = chapterIndex + direction
    if (toIndex < 0 || toIndex >= story.chapters.length) return
    const chapters = [...story.chapters]
    const [moved] = chapters.splice(chapterIndex, 1)
    chapters.splice(toIndex, 0, moved)
    await editor.reorderChapters(chapters)
    setActiveChapterId(moved.id)
  }

  const handleMoveScene = async (chapter: Chapter, sceneIndex: number, direction: -1 | 1) => {
    const toIndex = sceneIndex + direction
    if (toIndex < 0 || toIndex >= chapter.scenes.length) return
    const scenes = [...chapter.scenes]
    const [moved] = scenes.splice(sceneIndex, 1)
    scenes.splice(toIndex, 0, moved)
    await editor.reorderScenes(chapter.id, scenes)
    setActiveChapterId(chapter.id)
    setActiveSceneId(moved.id)
  }

  const handleSave = async () => {
    const ok = await editor.saveContent()
    if (!ok) return
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const updatePublishStatus = async (newStatus: 'draft' | 'published') => {
    setPublishing(true)

    if (newStatus === 'published') {
      const compliance = await validateBookCompliance(bookId)
      const formatIssues = formatPublishIssues(story)
      if (!compliance.ok || formatIssues.length > 0) {
        setComplianceIssues([...formatIssues, ...(compliance.ok ? [] : compliance.issues)])
        setShowComplianceGate(true)
        setPublishing(false)
        return
      }

      const ok = await editor.saveContent()
      if (!ok) {
        setPublishing(false)
        return
      }

      const attested = await createPublishAttestation(bookId, {
        rightsCategory: compliance.rights?.rightsCategory,
        audioRightsConfirmed: compliance.rights?.audioRightsConfirmed,
        containsAiGeneratedContent: compliance.rights?.containsAiGeneratedContent,
        containsSyntheticAudio: compliance.rights?.containsSyntheticAudio,
        checkedAt: new Date().toISOString(),
      })
      if (!attested) {
        setComplianceIssues(['Could not record publish attestation. Confirm the legal compliance migration has been applied, then try again.'])
        setShowComplianceGate(true)
        setPublishing(false)
        return
      }
    }

    await import('@/lib/supabase/books').then(m => m.publishBook(bookId, newStatus))
    useStudioStore.setState(state => ({
      stories: state.stories.map(s =>
        s.id === bookId ? { ...s, status: newStatus } : s
      ),
    }))
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    setPublishing(false)
  }

  /** Called by GenerateAllModal as each block finishes, so the open editor reflects new audio live. */
  const handleBackgroundAudioReady = (blockId: string, audioUrl: string) => {
    for (const ch of story.chapters) {
      for (const sc of ch.scenes) {
        if (sc.blocks.some(bl => bl.id === blockId)) {
          store.updateBlock(story.id, ch.id, sc.id, blockId, { audioUrl } as any)
          return
        }
      }
    }
  }

  /** Called by GenerateAllImagesModal as each scene/cover image finishes. */
  const handleBackgroundImageReady = (target: 'cover' | string, url: string) => {
    if (target === 'cover') {
      store.updateStory(story.id, { coverImage: url })
      return
    }
    for (const ch of story.chapters) {
      if (ch.scenes.some(sc => sc.id === target)) {
        store.updateScene(story.id, ch.id, target, { sceneImage: url } as any)
        return
      }
    }
  }

  const getUncoveredCount = (): number => {
    let count = 0
    for (const ch of story.chapters) {
      for (const sc of ch.scenes) {
        for (const bl of sc.blocks) {
          if (bl.type !== 'pause' && bl.type !== 'sfx') {
            const hasAudio = 'audioUrl' in bl && Boolean((bl as { audioUrl?: string }).audioUrl)
            if (!hasAudio) count++
          }
        }
      }
    }
    return count
  }

  const handleSettingsSave = async (updates: Partial<import('@/types').Story>, rights: BookRights) => {
    const ok = await import('@/lib/supabase/books').then(m => m.updateBook(bookId, updates))
    if (!ok) return false
    const rightsOk = await saveBookRights(bookId, rights)
    if (!rightsOk) return false
    setBookRights({ ...rights, bookId })
    useStudioStore.setState(state => ({
      stories: state.stories.map(s => s.id === bookId ? { ...s, ...updates } : s)
    }))
    setShowSettings(false)
    return true
  }

  const handleImport = async (parsed: ParsedImport, destination: ImportDestination) => {
    let firstChapterId: string | null = null
    let firstSceneId:   string | null = null

    const bookMetadata: Partial<import('@/types').Story> = {
      ...(parsed.meta?.language ? { language: parsed.meta.language } : {}),
      ...(parsed.meta?.contentType ? { contentType: parsed.meta.contentType } : {}),
      ...(parsed.meta?.schemaVersion ? { schemaVersion: parsed.meta.schemaVersion } : {}),
      ...(parsed.meta?.sourceLanguage || parsed.meta?.targetLanguage ? {
        languages: {
          ...(parsed.meta.sourceLanguage ? { source: { code: parsed.meta.sourceLanguage } } : {}),
          ...(parsed.meta.targetLanguage ? { target: { code: parsed.meta.targetLanguage } } : {}),
        },
      } : {}),
      ...(parsed.meta?.level ? { level: parsed.meta.level } : {}),
      ...(parsed.meta?.practiceMode ? { practiceMode: parsed.meta.practiceMode } : {}),
    }
    if (Object.keys(bookMetadata).length > 0) {
      const updated = await import('@/lib/supabase/books').then(m => m.updateBook(bookId, bookMetadata))
      if (updated) {
        useStudioStore.setState(state => ({
          stories: state.stories.map(s => s.id === bookId ? { ...s, ...bookMetadata } : s),
        }))
      }
    }

    // Auto-create any characters named in a ::CAST block (folder/pagecast imports)
    // that don't already exist on this book, then build the name → characterId map
    // used to resolve dialogue/thought blocks. The pageCast parser stores the
    // character name (e.g. "pip") in characterId as a hint until resolved here.
    const newCast = await autoCreateMissingCast(story.id, parsed.cast, story.characters)
    if (newCast.length > 0) {
      useStudioStore.setState(state => ({
        stories: state.stories.map(s => s.id === story.id
          ? { ...s, characters: [...s.characters, ...newCast] }
          : s),
      }))
    }
    const charByName = buildCharacterNameMap([...story.characters, ...newCast])
    const resolveCharacter = (block: StoryBlock) => resolveBlockCharacter(block, charByName)

    if (destination.mode === 'current-beat') {
      const blocks = parsed.chapters.flatMap(parsedCh =>
        parsedCh.scenes.flatMap(parsedSc => parsedSc.blocks.map(resolveCharacter))
      )
      await editor.insertBlocks(destination.chapterId, destination.sceneId, blocks, destination.insertIndex)
      setActiveChapterId(destination.chapterId)
      setActiveSceneId(destination.sceneId)
      setShowImport(false)
      return
    }

    for (const parsedCh of parsed.chapters) {
      const ch = await editor.addChapter(parsedCh.title)
      if (!ch) continue
      if (!firstChapterId) {
        firstChapterId = ch.id
        setExpandedChapters(prev => new Set([...Array.from(prev), ch.id]))
      }

      for (const parsedSc of parsedCh.scenes) {
        const sc = await editor.addScene(ch.id, parsedSc.title)
        if (!sc) continue
        if (!firstSceneId) firstSceneId = sc.id

        for (const block of parsedSc.blocks) {
          await editor.addBlock(ch.id, sc.id, resolveCharacter(block))
        }
      }
    }

    // Navigate to the first imported chapter/scene
    if (firstChapterId) setActiveChapterId(firstChapterId)
    if (firstSceneId)   setActiveSceneId(firstSceneId)
    setShowImport(false)
  }

  const handlePublishAnyway = async () => {
    setShowPublishQA(false)
    await updatePublishStatus('published')
  }

  const toggleChapter = (id: string) => {
    setExpandedChapters(prev => {
      const n = new Set(prev)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  const handleChaptersResizeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = chaptersWidth

    const handleMove = (moveEvent: PointerEvent) => {
      const nextWidth = Math.min(420, Math.max(208, startWidth + moveEvent.clientX - startX))
      setChaptersWidth(nextWidth)
    }

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
  }

  return (
    <>
      <Header title={story.title}>
        <button className="btn-ghost text-xs px-2 py-1.5" onClick={() => router.push('/dashboard')}>
          <ArrowLeft size={13} /> Dashboard
        </button>
        <button
          className="btn-ghost text-xs px-2 py-1.5 border border-bg-border hover:border-accent/40"
          onClick={() => setShowImport(true)}
          title="Import text from .txt or .md file"
        >
          <FileText size={13} /> Import Text
        </button>
        <button
          className="btn-ghost text-xs px-2 py-1.5 border border-bg-border hover:border-gold/50 hover:text-gold"
          onClick={() => setShowGenerateAll(true)}
          title="Generate audio for every block that's missing it"
        >
          <Wand2 size={13} /> Generate All
        </button>
        <button
          className="btn-ghost text-xs px-2 py-1.5 border border-bg-border hover:border-gold/50 hover:text-gold"
          onClick={() => setShowGenerateAllImages(true)}
          title="Checks .casts/<slug>/images/ + cover.* first and syncs any finalized files; generates a candidate for anything still missing"
        >
          <ImagePlus size={13} /> Generate Images
        </button>
        <button
          className="btn-ghost text-xs px-2 py-1.5"
          onClick={() => setShowSettings(true)}
          title="Book metadata"
        >
          <Settings2 size={13} /> Settings
        </button>
        <button
          className="btn-secondary text-xs"
          onClick={() => window.open(`${process.env.NEXT_PUBLIC_READER_URL ?? 'http://localhost:3800'}/reader/${bookId}?preview=1`, '_blank')}
        >
          <Eye size={13} /> Preview
        </button>
        <button
          className={clsx('text-xs', story.status === 'published' ? 'btn-secondary text-success' : 'btn-secondary')}
          disabled={publishing || editor.saving}
          onClick={async () => {
            if (story.status !== 'published') {
              const uncovered = getUncoveredCount()
              if (uncovered > 0) { setShowPublishQA(true); return }
            }
            const newStatus = story.status === 'published' ? 'draft' : 'published'
            await updatePublishStatus(newStatus as 'draft' | 'published')
          }}
        >
          {publishing
            ? <><Loader2 size={13} className="animate-spin" /> Publishing</>
            : story.status === 'published'
              ? <><Film size={13} /> Unpublish</>
              : <><Film size={13} /> Publish</>}
        </button>
        <button
          className={clsx('text-xs', saved ? 'btn-secondary text-success' : editor.isDirty ? 'btn-primary' : 'btn-secondary')}
          onClick={handleSave}
          disabled={editor.saving || (!editor.isDirty && !saved)}
          title={editor.isDirty ? 'Save story content to database' : 'No unsaved story content changes'}
        >
          {editor.saving ? (
            <><Loader2 size={13} className="animate-spin" /> Saving</>
          ) : saved ? (
            <><Check size={13} /> Saved</>
          ) : editor.isDirty ? (
            <><Save size={13} /> Save changes</>
          ) : (
            <><Check size={13} /> Saved</>
          )}
        </button>
        {editor.isDirty && !editor.saving && !saved && (
          <span className="text-[11px] text-gold border border-gold/30 bg-gold/10 rounded-full px-2 py-1">
            Unsaved edits
          </span>
        )}
      </Header>

      <div className="flex-1 flex flex-col overflow-hidden lg:flex-row">

        {/* ── LEFT: Chapter / Scene Navigator ── */}
        <aside
          className="relative flex max-h-[34dvh] w-full shrink-0 flex-col border-b border-bg-border bg-bg-secondary lg:max-h-none lg:w-[var(--chapters-width)] lg:border-b-0 lg:border-r"
          style={{ '--chapters-width': `${chaptersWidth}px` } as CSSProperties}
        >
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-bg-border">
            <span className="text-text-muted text-[10px] font-semibold uppercase tracking-wide">Chapters</span>
            <button onClick={() => setShowChapterInsert(true)} className="text-text-muted hover:text-accent transition-colors p-0.5">
              <Plus size={13} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-1">
            {story.chapters.length === 0 ? (
              <div className="text-center py-8 px-3 space-y-2">
                <Layers size={24} className="text-text-muted mx-auto" />
                <p className="text-text-muted text-xs">No chapters yet</p>
                <button onClick={() => setShowChapterInsert(true)} className="btn-secondary text-xs w-full justify-center">
                  <Plus size={11} /> Add chapter
                </button>
              </div>
            ) : (
              story.chapters.map((chapter, chapterIndex) => (
                <div key={chapter.id}>
                  {/* Chapter row */}
                  <div
                    className={clsx(
                      'flex items-center gap-1.5 px-2 py-2 cursor-pointer group',
                      activeChapterId === chapter.id ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
                    )}
                    onClick={() => { setActiveChapterId(chapter.id); toggleChapter(chapter.id) }}
                  >
                    <button className="shrink-0 text-text-muted hover:text-text-secondary" onClick={e => { e.stopPropagation(); toggleChapter(chapter.id) }}>
                      {expandedChapters.has(chapter.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    <BookOpen size={11} className="shrink-0 text-text-muted" />
                    <InlineEdit
                      value={chapter.title}
                      onSave={v => editor.renameChapter(chapter.id, v)}
                      className="text-xs flex-1 min-w-0 truncate"
                    />
                    <button
                      className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-accent transition-all disabled:opacity-20"
                      disabled={chapterIndex === 0}
                      title="Move chapter up"
                      onClick={e => { e.stopPropagation(); handleMoveChapter(chapterIndex, -1) }}
                    >
                      <ArrowUp size={10} />
                    </button>
                    <button
                      className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-accent transition-all disabled:opacity-20"
                      disabled={chapterIndex === story.chapters.length - 1}
                      title="Move chapter down"
                      onClick={e => { e.stopPropagation(); handleMoveChapter(chapterIndex, 1) }}
                    >
                      <ArrowDown size={10} />
                    </button>
                    <button
                      className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-danger transition-all"
                      onClick={e => { e.stopPropagation(); editor.removeChapter(chapter.id) }}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>

                  {/* Scenes */}
                  {expandedChapters.has(chapter.id) && (
                    <div className="pl-5 pb-1">
                      {chapter.scenes.map((scene, sceneIndex) => (
                        <div
                          key={scene.id}
                          className={clsx(
                            'flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer text-xs group',
                            activeSceneId === scene.id
                              ? 'bg-accent/15 text-accent'
                              : 'text-text-muted hover:text-text-secondary hover:bg-bg-elevated'
                          )}
                          onClick={() => { setActiveSceneId(scene.id); setActiveChapterId(chapter.id) }}
                        >
                          <Film size={10} className="shrink-0" />
                          <InlineEdit
                            value={scene.title}
                            onSave={v => editor.renameScene(chapter.id, scene.id, v)}
                            className="flex-1 min-w-0 truncate"
                          />
                          <span className="opacity-0 group-hover:opacity-100 text-[10px] text-text-muted">
                            {scene.blocks.length}
                          </span>
                          <button
                            className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-accent transition-all disabled:opacity-20"
                            disabled={sceneIndex === 0}
                            title="Move scene up"
                            onClick={e => { e.stopPropagation(); handleMoveScene(chapter, sceneIndex, -1) }}
                          >
                            <ArrowUp size={9} />
                          </button>
                          <button
                            className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-accent transition-all disabled:opacity-20"
                            disabled={sceneIndex === chapter.scenes.length - 1}
                            title="Move scene down"
                            onClick={e => { e.stopPropagation(); handleMoveScene(chapter, sceneIndex, 1) }}
                          >
                            <ArrowDown size={9} />
                          </button>
                          <button
                            className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-danger transition-all"
                            onClick={e => { e.stopPropagation(); editor.removeScene(chapter.id, scene.id) }}
                          >
                            <Trash2 size={9} />
                          </button>
                        </div>
                      ))}
                      <button
                        className="flex items-center gap-1 px-2 py-1 text-[10px] text-text-muted hover:text-accent transition-colors w-full"
                        onClick={() => handleAddScene(chapter.id)}
                      >
                        <Plus size={10} /> Add scene
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chapters column"
            title="Drag to resize chapters column"
            onPointerDown={handleChaptersResizeStart}
            className="absolute -right-1 top-0 hidden h-full w-2 cursor-col-resize bg-transparent transition-colors hover:bg-accent/25 lg:block"
          />
        </aside>

        {/* ── CENTER: Block Editor Canvas ── */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {editor.saving && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-bg-primary/70 backdrop-blur-sm">
              <div className="card-elevated flex items-center gap-2 px-4 py-3 text-sm text-text-secondary">
                <Loader2 size={15} className="animate-spin text-accent" />
                Saving story content...
              </div>
            </div>
          )}
          {activeScene ? (
            <>
              {/* Scene header bar */}
              <div className="flex flex-wrap items-center gap-2 border-b border-bg-border bg-bg-secondary/50 px-4 py-3 shrink-0 sm:gap-3 sm:px-5">
                <Film size={14} className="text-text-muted" />
                <div className="min-w-0 flex-1 text-sm text-text-secondary">
                  <span className="text-text-muted">{activeChapter?.title}</span>
                  <ChevronRight size={12} className="inline mx-1 text-text-muted" />
                  <span className="text-text-primary font-medium">{activeScene.title}</span>
                </div>
                <div className="flex w-full items-center gap-2 text-xs text-text-muted sm:ml-auto sm:w-auto">
                  {activeScene.blocks.length} beat{activeScene.blocks.length !== 1 ? 's' : ''}
                  <button
                    className={clsx('btn-ghost ml-auto px-2 py-1 text-xs sm:ml-0', rightPanel === 'scene' && 'bg-accent/15 text-accent')}
                    onClick={() => setRightPanel(rightPanel === 'scene' ? null : 'scene')}
                  >
                    <Settings2 size={12} /> Atmosphere
                  </button>
                </div>
              </div>

              {/* Blocks */}
              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-3 sm:px-5">
                {activeScene.blocks.length === 0 ? (
                  <div className="text-center py-16 space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-bg-elevated border border-dashed border-bg-border flex items-center justify-center mx-auto">
                      <Plus size={22} className="text-text-muted" />
                    </div>
                    <p className="text-text-secondary text-sm">This scene has no story beats yet.</p>
                    <p className="text-text-muted text-xs">Add a Narration, Dialogue, or other block below.</p>
                  </div>
                ) : (
                  activeScene.blocks.map((block, idx) => (
                    <BlockItem
                      key={block.id}
                      block={block}
                      bookId={bookId}
                      characters={story.characters}
                      onUpdate={updates => editor.editBlock(activeChapterId!, activeSceneId!, block.id, updates)}
                      onDelete={() => editor.removeBlock(activeChapterId!, activeSceneId!, block.id)}
                      onMoveUp={() => handleMoveBlock(idx, -1)}
                      onMoveDown={() => handleMoveBlock(idx, 1)}
                      onInsertAbove={type => handleAddBlock(type, idx)}
                      canMoveUp={idx > 0}
                      canMoveDown={idx < activeScene.blocks.length - 1}
                      dragHandleProps={{}}
                    />
                  ))
                )}

                {/* Add block */}
                <div className="pt-2">
                  <AddBlockMenu onAdd={type => handleAddBlock(type)} />
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center space-y-4">
                <Layers size={48} className="text-text-muted mx-auto" />
                <div>
                  <p className="text-text-secondary font-medium">No scene selected</p>
                  <p className="text-text-muted text-sm mt-1">
                    {story.chapters.length === 0
                      ? 'Start by adding your first chapter.'
                      : 'Select or create a scene in the left panel.'}
                  </p>
                </div>
                {story.chapters.length === 0 && (
                  <button className="btn-primary mx-auto" onClick={() => setShowChapterInsert(true)}>
                    <Plus size={14} /> Add First Chapter
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        {/* ── RIGHT: Scene Atmosphere Panel ── */}
        {rightPanel === 'scene' && activeScene && activeChapterId && (
          <SceneAtmospherePanel
            scene={activeScene}
            storyId={story.id}
            chapterId={activeChapterId}
            bookId={bookId}
            onClose={() => setRightPanel(null)}
          />
        )}
      </div>

      {/* ── Import Text Modal ── */}
      {showImport && (
        <TextImportModal
          onImport={handleImport}
          onClose={() => setShowImport(false)}
          activeChapterId={activeChapterId}
          activeSceneId={activeSceneId}
          activeChapterTitle={activeChapter?.title}
          activeSceneTitle={activeScene?.title}
          activeBeatCount={activeScene?.blocks.length ?? 0}
          canInsertAtActiveBeat={Boolean(activeChapterId && activeSceneId)}
        />
      )}

      {/* ── Generate All Missing Audio ── */}
      {showGenerateAll && (
        <GenerateAllModal
          story={story}
          bookId={bookId}
          onClose={() => setShowGenerateAll(false)}
          onBlockAudioReady={handleBackgroundAudioReady}
        />
      )}

      {/* ── Generate Scene & Cover Images ── */}
      {showGenerateAllImages && (
        <GenerateAllImagesModal
          story={story}
          bookId={bookId}
          onClose={() => setShowGenerateAllImages(false)}
          onImageReady={handleBackgroundImageReady}
        />
      )}


      {showChapterInsert && (
        <ChapterInsertDialog
          chapters={story.chapters}
          activeChapterId={activeChapterId}
          onAdd={handleAddChapter}
          onClose={() => setShowChapterInsert(false)}
        />
      )}

      {/* Book settings panel */}
      {showSettings && (
        <BookSettingsPanel
          story={story}
          rights={bookRights}
          onClose={() => setShowSettings(false)}
          onSave={handleSettingsSave}
        />
      )}

      {/* Compliance publish gate */}
      {showComplianceGate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="card-elevated w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-danger/20 flex items-center justify-center shrink-0">
                <X size={16} className="text-danger" />
              </div>
              <div>
                <h3 className="text-text-primary font-semibold">Rights & Compliance needed</h3>
                <p className="text-text-secondary text-sm mt-1">
                  Complete the publishing requirements before this Cast can go live.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-danger/20 bg-danger/10 p-3 space-y-2">
              {complianceIssues.map(issue => (
                <div key={issue} className="flex items-start gap-2 text-xs text-text-secondary">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-danger shrink-0" />
                  {issue}
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end">
              <button className="btn-secondary text-sm" onClick={() => setShowComplianceGate(false)}>
                Close
              </button>
              <button
                className="btn-primary text-sm"
                onClick={() => { setShowComplianceGate(false); setShowSettings(true) }}
              >
                Open Book Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Publish QA gate */}
      {showPublishQA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="card-elevated w-full max-w-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-warning/20 flex items-center justify-center shrink-0">
                <Film size={16} className="text-warning" />
              </div>
              <div>
                <h3 className="text-text-primary font-semibold">Missing voice audio</h3>
                <p className="text-text-secondary text-sm mt-1">
                  {getUncoveredCount()} block{getUncoveredCount() !== 1 ? 's' : ''} don't have audio yet.
                  Readers in Audiobook mode will hear browser TTS instead of your recorded voice.
                </p>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="btn-secondary text-sm" onClick={() => setShowPublishQA(false)}>
                Go back
              </button>
              <button
                className="btn-primary text-sm"
                onClick={handlePublishAnyway}
                disabled={publishing || editor.saving}
              >
                {publishing ? 'Publishing...' : 'Publish anyway'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
