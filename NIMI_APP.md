# WatchParty

WatchParty is a local-first dark-cinema screening room and AI film club for Nimi Desktop and Hosted Web. Play local video files directly in your browser, import `.srt` or `.vtt` subtitles into an interactive timestamped transcript sidebar, organize custom screening queues, capture timestamped reaction notes and bookmarks, and launch immediately offline with built-in demo screenings—no account, cloud room server, or third-party API keys required.

## First steps

1. Open WatchParty to enter your personal screening room immediately in Guest Preview mode. Press **Play** on the built-in offline demo screening to explore synchronized cinema subtitles, timestamped notes, and the queue—or click **Open Video** (or drag and drop a local `.mp4`, `.webm`, or `.mov` file onto the screen) to screen your own film.
2. Click **Import SRT/VTT** (or open the **Subtitles** tab in the sidebar) to attach local `.srt` or `.vtt` captions. Click any transcript line to jump straight to that moment, or select lines you want to study.
3. Add timestamped reactions and bookmarks from the **Notes** tab (or click quick reaction stamps below the player) to build a screening log for your film club.
4. Click **AI Film Companion** in the top bar whenever you want on-demand help:
   - **Scene Explainer (Spoiler-Free):** Explains idioms, cinematic references, and subtext using only dialogue up to your current playback timestamp—never leaking later scenes.
   - **Translate Subtitles:** Translates the active or selected subtitle lines into your chosen language, with one-click **Save Bilingual Note** back into the room's timestamped notes.
   - **Club Discussion & Recap:** Summarizes your watched scene context and timestamped notes into a screening recap and discussion prompts.

## Models and configuration

AI model selection and routing are managed exclusively through Nimi Center on your Nimi PC. WatchParty never asks for or stores third-party provider API keys.

- **AI Film Companion (`companion`, required for AI actions):** Streams spoiler-free scene explanations, bilingual subtitle translations, and film club discussion recaps grounded on your current subtitle timestamp window and room notes. You can switch the active model directly from the model pill inside the AI Film Companion panel.

## Data handling and storage

- **Local-first browser storage:** Screening rooms, playlists/queues, imported subtitle transcripts, timestamped reaction notes, bookmarks, and saved bilingual AI notes are stored locally in your browser's `localStorage`.
- **Portable backups:** Use **Backup JSON** in the top bar at any time to export or restore your screening rooms, playlists, subtitles, and notes as a local `.json` file, or export room notes as Markdown from the **Notes** tab.
- **Local media privacy:** Local video files played via **Open Video** stay on your device as temporary browser `Blob` URLs and are never uploaded to external servers.
- **On-demand AI context:** Only the subtitle window (capped at your current timestamp for spoiler safety) and notes needed for your requested AI Film Companion action are sent to your configured Nimi Runtime model slot when you click run. Disconnecting Nimi Runtime only stops active AI streams and never clears your local playlists, subtitles, or notes.

## Known limitations

- **Local video file re-attachment:** Browsers cannot persist direct filesystem paths across page reloads for security reasons. Your playlist metadata, subtitles, and timestamped notes persist automatically, while local video files need to be re-selected when reopening a session.
- **Codec support:** Local playback relies on codecs supported by your browser or Nimi Desktop Chromium engine (MP4/H.264, WebM/VP9/AV1, Ogg).
- **Single-session AI streams:** Streaming AI Companion outputs run in the active window session; closing or reloading cancels in-flight streams cleanly.

## Help and source

- Nimi adaptation repository: https://github.com/nimiplatform/watchparty
- Issue tracker and support: https://github.com/nimiplatform/watchparty/issues
- Upstream project (MIT): https://github.com/howardchung/watchparty
