# PageCast Cast Format Architecture

Status: Approved (2026-12-31). Step 1 implemented on branch `feat/cast-format-core`.
Date: 2026-12-30
Builds on: `PAGECAST_CONTENT_CONTRACT_V1.md`, `CAST_FORMAT_AUDIT_2026-10-20.md`, `COMIC_MODE_PLAN.md`

## 1. Decision

**One PageCast core. Each Cast Format is a plug-in with its own Studio engine and Reader presenter.**

Accounts, storage, voices, audio, publishing, payment, library and progress are built once. A new format adds only how a Cast is made and how it is experienced.

## 2. Where the code stands today

| Fact | Effect on new formats |
|---|---|
| `contentType` allows only `cast` and `language_pack`, enforced by a database check (migration 022) | Every new format needs a schema change |
| Reader maps any value other than `language_pack` to `cast` (`reader-app/src/lib/supabase/books.ts`) | A comic would silently play as an ordinary Cast |
| Reader page is one 1,753-line file; Studio editor page is 924 lines | Adding `if (comic)` branches will make both fragile |
| Each app keeps its own copy of the types; `packages/` has no files | The two apps can drift apart |
| Python media scripts parse the text files on their own | They cannot tell which format they are processing |

## 3. Three things to keep separate

| Axis | Meaning | Examples |
|---|---|---|
| **Cast Format** | How it is created and presented | novel, comic, language, bedbook |
| **Genre** | What it is about | fantasy, history, faith |
| **Language** | What it is spoken in | en, ms, id |

A bedtime fantasy in Malay is `format=bedbook`, `genre=fantasy`, `language=ms`. Do not create a format for something that needs no different engine or presentation.

## 4. Core and format responsibilities

**Core (shared):** Book → Chapter → Scene → Block, characters and voices, TTS and audio assets, image and sound assets, rights and compliance, publish, price and entitlement, reading progress.

**Format (owned by the plug-in):**

```ts
interface CastFormat {
  id: string                 // 'novel' | 'comic' | 'language' | 'bedbook' | ...
  version: number
  label: string
  blockTypes: BlockType[]    // which core blocks it uses
  data: {                    // extra fields, validated per format
    book?: Schema; scene?: Schema; block?: Schema
  }
  validate(story: Story): Issue[]        // publish gate
  media: {                                // what must be generated
    sceneImage: 'required' | 'optional'
    blockAudio: 'required' | 'optional'
  }
}

interface StudioEngine   { templates; importRules; EditorView; pipelineSteps }
interface ReaderPresenter { PlayerView; playbackRules; defaultPrefs }
```

Rule: no code outside the format registry checks which format a Cast is.

## 5. The first four formats

| | Novel | Language | Comic | Bedbook (bedtime book) |
|---|---|---|---|---|
| Creator thinks in | Chapters and prose | Phrase pairs and practice turns | Panels | Short calm spreads |
| Studio engine | Block editor (today's) | Paired L1/L2 editor, practice timing | Panel board: one image per scene with captions and bubbles | Picture-and-line editor, wind-down pacing |
| Reader presenter | Read / listen / cinematic (today's) | Language-tagged lines, pause and speak, repeat | Full-screen panel, bubbles timed to audio, swipe | Large art, dim theme, slow voice, sleep timer, fade out |
| Extra data | None | Languages, level, learning role, pairing | Bubble position, panel framing | Sleep timer, bedtime length |
| Publish gate | Spoken blocks have a voice | Every spoken block has one matching language | Every scene has an approved image; captions fit | Within length limit; no loud SFX |

Comic note: `COMIC_MODE_PLAN.md` assumed no Studio or Reader changes. This proposal replaces that assumption. Its writing rules and one-image-per-scene model still apply.

## 6. Data model

- `books.cast_format text not null default 'novel'` and `books.format_version int not null default 1`.
- `format_data jsonb` on books and scenes; block extras stay in the existing `blocks.content` JSON.
- No database list of allowed formats. The registry validates the value.
- Migration: `content_type='cast'` → `novel`; `content_type='language_pack'` → `language`. Keep `content_type` until both apps read the new field.
- Source text header: `CastFormat: comic`. Missing means `novel`, or `language` for existing language packs.
- **An unknown format is never played as a novel.** The Reader says the Cast needs a newer version.
- A Cast's format is fixed at creation. Changing it means making a converted copy.

## 7. Code layout

```text
packages/core/src/formats/              format rules: id, version, blocks, media, publish checks
apps/reader-app/src/components/formats/ how each format plays
apps/creator-studio/src/                how each format is made
```

Format rules are shared. Players and editors live inside their own app, because shared packages cannot declare npm dependencies such as React. The Reader picks a player from the Cast's format and can load each one on demand once there is more than one.

Apps reach shared code through a TypeScript path alias (`@pagecast/core`) and Next's `externalDir` option. npm workspaces stay switched off, so each app keeps installing and building on its own. Shared packages therefore cannot declare npm dependencies of their own.

## 8. Order of work

**Progress:** steps 0 to 2 are on `main`, and `docs/migrations/023_cast_format.sql` was applied to the live database on 2027-01-01. Step 3 is built on `feat/cast-format-language` and awaiting review. Studio gets its own editor dispatch in step 4, when a second editor exists.

**Language rules** live in `packages/core/src/formats/language.ts` and run at import and at publish from the Studio editor. Import is strict. Publish lets a block without its own language use its cast member's. Publishing from the Dashboard card does not run these checks yet.

**Source header:** `CastFormat: language` is read and written for Language Packs, and `CastFormat: comic` is refused until step 4. Novel export is unchanged.

**First release: Novel, Language and Comic.** Bedbook follows it.

| Step | Work | Done when | Release |
|---|---|---|---|
| 0 | Approve this document and section 9 | Decisions recorded | First |
| 1 | Shared package setup | Both apps build and deploy while importing from `packages/core` | First |
| 2 | Registry and data fields, move current behaviour into `novel`; trial one comic scene through the contract | Existing Casts look and play the same; the contract needs no comic special case | First |
| 3 | Move Language Pack into `language` | The id→en and en→zh packs pass end to end | First |
| 4 | Comic engine and presenter | One new comic Cast goes from Studio to published Reader | First |
| 5 | Release check across all three | One Cast of each format passes create, publish, buy and play | First |
| 6 | Bedbook | Same test with one bedbook | Later |

The trial in step 2 is there because Comic differs most from today's product. It exposes gaps in the contract before two formats depend on it.

### Comic scope for the first release (proposed)

- **In:** one image per scene, captions and speech bubbles in preset positions, audio per block, swipe and auto-play, image approval before publish.
- **Out:** several panels per page, free-form bubble dragging, animation, converting existing novels into comics.
- **Main risk:** keeping characters looking the same from panel to panel. Test this on one full comic Cast early in step 4.

## 9. Decisions (approved 2026-12-31)

1. The term **Cast Format**, stored as `cast_format`.
2. Existing Casts become `novel`.
3. Format is fixed per Cast.
4. The comic scope above.

**Decided (2026-12-31):** Novel, Language and Comic are in the first release. Bedbook means a bedtime book.

**Open, before step 6:** whether Bedbook is for children, which affects child safety and privacy rules.
