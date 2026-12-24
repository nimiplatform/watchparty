# WatchParty — Multi-Device Synchronized Screening Room & AI Film Club

WatchParty runs an embedded **zero-database upstream WatchParty Express 5 + Socket.IO 4.8 server** directly inside a Nimi Native Desktop app (`native` Electron host), paired with a dark-cinema screening room, interactive SRT/VTT subtitle theater, timestamped film club notes, and an optional spoiler-free **AI Film Companion**.

## First Steps

1. **Host or Join a Live Synchronized Room** — Click **Live Sync** in the top bar to create a real WatchParty Socket.IO room (with authentic upstream 3-word room slugs generated from `words/`) on the embedded local server, or connect to another WatchParty server URL.
2. **Invite a Second Device on Your LAN** — Toggle **LAN Host (`0.0.0.0`)** inside **Live Sync** when you want friends on the same Wi-Fi/LAN to join your room URL (`http://<LAN-IP>:<port>/?room=<slug>`). Play, pause, seek, playback rate, loop, roster, and live chat synchronize across all connected Socket.IO clients in real time.
3. **Load Local Video & SRT/VTT Subtitles** — Click **Open Video** or drag and drop `.mp4`/`.webm`/`.mov` files and `.srt`/`.vtt` subtitles directly onto the theater stage. Click any subtitle line to seek immediately, or select lines to translate.
4. **Take Timestamped Film Club Notes** — Press `B` to bookmark the active scene or open the **Notes** tab to record timestamped reactions and export your club discussion as Markdown.

## Optional Spoiler-Free AI Film Companion (Nimi Runtime)

Click **AI Film Companion** whenever you want on-demand cinema commentary powered by your connected Nimi PC (`companion` slot):

- **Explain Scene (Spoiler-Free)** — Explains idioms, cultural allusions, and subtext strictly capped at your current playback timestamp (`<= currentTime + 2s`).
- **Translate Subtitles** — Translates selected or recent subtitle cues into your target language and saves bilingual notes in one click.
- **Film Club Recap & Prompts** — Summarizes the watched segment and your room notes into discussion prompts.

## Data Ownership & Privacy

- By default, the embedded WatchParty Express/Socket.IO server listens only on `127.0.0.1` (local loopback). LAN hosting (`0.0.0.0`) is strictly opt-in via the **LAN Host** toggle inside **Live Sync**.
- Screening playlists, subtitles, and timestamped notes stay locally inside your desktop host profile. Ephemeral live Socket.IO room state exists only in memory while the app is open.
- Signing out, revoking Nimi access, or switching accounts aborts active AI streams and clears ephemeral AI Companion output while **never deleting** your saved rooms, subtitles, or notes.

## Differences from Upstream Hosted WatchParty

- Restores upstream WatchParty's core zero-DB Express 5 + Socket.IO 4.8 room synchronization engine (`CMD:host`, `CMD:play`, `CMD:pause`, `CMD:seek`, `CMD:playbackRate`, `CMD:loop`, `CMD:chat`, `CMD:name`, `CMD:playlist*`, `REC:*`) and moniker word lists (`words/`) locally.
- Optional cloud SaaS backends from upstream (`PostgreSQL` permanent rooms, `Redis` shard metrics, `Firebase` auth, `Stripe` billing, and Docker cloud `vBrowser` VMs) are intentionally excluded so WatchParty works out of the box with zero external servers or accounts.

## Help & Upstream Project

- [Nimi fork](https://github.com/nimiplatform/watchparty) · [Report an issue](https://github.com/nimiplatform/nimi/issues)
- Upstream WatchParty project (MIT License): https://github.com/howardchung/watchparty
