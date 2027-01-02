import NovelPlayer from '@/components/formats/NovelPlayer'
import type { Story } from '@/types'

// Language Casts use the novel playback engine and add what is specific to learning.
export default function LanguagePlayer({ story }: { story: Story }) {
  const source = story.languages?.source?.code
  const target = story.languages?.target?.code
  return (
    <NovelPlayer
      story={story}
      coverBadges={
        <div className="flex gap-2 flex-wrap">
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-accent/80 text-white backdrop-blur-sm">
            Language Pack
          </span>
          {source && target && (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/15 text-white/90 backdrop-blur-sm">
              {source.toUpperCase()} → {target.toUpperCase()}
            </span>
          )}
          {story.level && (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/15 text-white/90 backdrop-blur-sm">
              {story.level}
            </span>
          )}
        </div>
      }
    />
  )
}
