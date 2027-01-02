'use client'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState, type ComponentType } from 'react'
import { resolveCastFormat, type CastFormatId } from '@pagecast/core'
import LanguagePlayer from '@/components/formats/LanguagePlayer'
import NovelPlayer from '@/components/formats/NovelPlayer'
import { getStory } from '@/data/stories'
import { fetchBook } from '@/lib/supabase/books'
import type { Story } from '@/types'

const PRESENTERS: Partial<Record<CastFormatId, ComponentType<{ story: Story }>>> = {
  novel: NovelPlayer,
  language: LanguagePlayer,
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>()
  const [story, setStory] = useState<Story | null | undefined>(undefined)

  // Load story: Supabase first, demo fallback
  useEffect(() => {
    if (!id) return
    fetchBook(id).then(book => {
      setStory(book ?? getStory(id) ?? null)
    }).catch(() => setStory(getStory(id) ?? null))
  }, [id])

  // The novel player also shows the loading and not-found states.
  if (!story) return <NovelPlayer story={story} />

  const resolved = resolveCastFormat(story)
  const Player = resolved.supported ? PRESENTERS[resolved.format.id] : undefined
  if (!Player) {
    return (
      <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center text-center px-6 gap-4">
        <p className="text-text-primary font-semibold">This Cast needs a newer version of PageCast.</p>
        <p className="text-text-secondary text-sm">Refresh the page. If you still see this, please try again later.</p>
        <Link href="/store" className="btn btn-primary">Explore TaleVerse</Link>
      </div>
    )
  }
  return <Player story={story} />
}
