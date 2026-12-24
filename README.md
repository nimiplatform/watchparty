> **Independent Nimi adaptation** of [howardchung/watchparty](https://github.com/howardchung/watchparty)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# WatchParty — Personal Screening Room & AI Film Club

> **Upstream attribution:** Adapted for Nimi (`managed-web` + `web`) from [howardchung/watchparty](https://github.com/howardchung/watchparty) (MIT License) at baseline commit `e591c63968187c4789b8c089da9b1613aa695a07`.

WatchParty for Nimi transforms WatchParty into a sleek, dark-cinema, local-first **Personal Screening Room, Local Video/Subtitle Theater & AI Film Club** with zero Redis, Postgres, Firebase, or YouTube API key dependencies.

## Features

- **Local-First Cinema Theater:** Play local video files directly via browser `File`/`Blob` URLs (drag-and-drop or file picker) alongside built-in offline demo screenings with procedural canvas projection so the theater works immediately out of the box.
- **Interactive SRT / VTT Subtitle Sidebar:** Import `.srt` or `.vtt` subtitle files (or paste raw cues), view synchronized cinema captions overlaid on the screen, search dialogue, click any cue to seek, and select lines for AI study or translation.
- **Screening Rooms, Playlists & Timestamped Film Club Notes:** Manage multiple personal screening rooms, reorder screening queues, capture timestamped reaction notes and bookmarks, and export/import full JSON backups or Markdown club notes locally (`localStorage`).
- **On-Demand AI Film Companion (Nimi Runtime):** Open the unobtrusive **AI Film Companion** drawer (`companion` text generation slot) for:
  - **Scene & Subtitle Explainer (Spoiler-Free):** Strictly caps context at your current playback timestamp so later scenes are never spoiled.
  - **Translate Subtitles:** Translates active or selected cues with one-click **Save Bilingual Note** directly into your room's timestamped notes.
  - **Film Club Discussion & Recap:** Generates a screening recap and discussion prompts from your watched scene window and room notes.

## Development

```bash
pnpm install
pnpm run test:app
pnpm run build
pnpm run build:web
pnpm exec nimi-app check
```

## License

MIT License — preserved from upstream [LICENSE](./LICENSE).
