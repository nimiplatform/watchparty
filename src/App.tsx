import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@mantine/core";
import type { ChatMessage, RoomUser, StringDict } from "../server/types";
import { FilmCompanionDrawer } from "./components/FilmCompanionDrawer";
import { LiveSyncModal } from "./components/LiveSyncModal";
import { ScreeningSidebar, type SidebarTab } from "./components/ScreeningSidebar";
import { TheaterStage } from "./components/TheaterStage";
import { TopBar } from "./components/TopBar";
import {
  createWatchPartyRoom,
  fetchEmbeddedServerInfo,
  toggleEmbeddedServerLanMode,
  WatchPartyRoomClient,
  type EmbeddedServerInfo,
} from "./sync/watchPartySocket";
import {
  addLocalVideoToRoom,
  addReactionNote,
  createInitialStoreData,
  createScreeningRoom,
  deleteReactionNote,
  deleteScreeningRoom,
  exportRoomNotesMarkdown,
  exportStoreBackupJson,
  getActiveItem,
  getActiveRoom,
  loadStoreData,
  parseStoreBackupJson,
  removePlaylistItem,
  reorderPlaylistItem,
  saveStoreData,
  selectPlaylistItem,
  setScreeningItemSubtitles,
  updateScreeningItemDuration,
} from "./store/screeningStore";
import type {
  AiCompanionMode,
  NoteCategory,
  WatchPartyStoreData,
} from "./types/screening";
import {
  findActiveCue,
  formatTimestamp,
  parseSubtitles,
} from "./utils/subtitles";

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isSubtitleFile(file: File): boolean {
  return /\.(srt|vtt)$/i.test(file.name);
}

export const App: React.FC = () => {
  const [store, setStore] = useState<WatchPartyStoreData>(() => loadStoreData());
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("subtitles");
  const [theaterMode, setTheaterMode] = useState(false);

  const activeRoom = useMemo(() => getActiveRoom(store), [store]);
  const activeItem = useMemo(() => getActiveItem(activeRoom), [activeRoom]);

  const [currentTime, setCurrentTime] = useState<number>(
    () => activeRoom.lastPlaybackTime || 0,
  );
  const [paused, setPaused] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [selectedCueIds, setSelectedCueIds] = useState<string[]>([]);

  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiMode, setAiMode] = useState<AiCompanionMode>("explain");
  const [notice, setNotice] = useState<string | null>(null);

  // Embedded WatchParty Express + Socket.IO multi-device sync state
  const [liveSyncOpen, setLiveSyncOpen] = useState(false);
  const [serverInfo, setServerInfo] = useState<EmbeddedServerInfo | null>(null);
  const [syncConnected, setSyncConnected] = useState(false);
  const [syncRoomName, setSyncRoomName] = useState<string | null>(null);
  const [syncServerOrigin, setSyncServerOrigin] = useState("");
  const [syncDisplayName, setSyncDisplayName] = useState("Cinema Host");
  const [syncRoster, setSyncRoster] = useState<readonly RoomUser[]>([]);
  const [syncNameMap, setSyncNameMap] = useState<StringDict>({});
  const [syncChat, setSyncChat] = useState<readonly ChatMessage[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const syncClientRef = useRef<WatchPartyRoomClient | null>(null);
  const applyingRemoteSyncRef = useRef(false);

  // In-memory Blob URLs for local video files attached in the current session.
  const [blobUrlMap, setBlobUrlMap] = useState<Record<string, string>>({});
  const blobUrlMapRef = useRef<Record<string, string>>({});
  blobUrlMapRef.current = blobUrlMap;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  // Discover embedded Electron WatchParty server passively (no error if unavailable in unit tests)
  useEffect(() => {
    let active = true;
    void fetchEmbeddedServerInfo().then((info) => {
      if (!active || !info) return;
      setServerInfo(info);
      setSyncServerOrigin((prev) => prev || info.origin);
    });
    return () => {
      active = false;
      syncClientRef.current?.disconnect();
      syncClientRef.current = null;
    };
  }, []);

  const connectLiveRoom = useCallback(
    (origin: string, roomSlug: string) => {
      syncClientRef.current?.disconnect();
      setSyncError(null);
      setSyncBusy(true);

      const client = new WatchPartyRoomClient(origin, roomSlug, syncDisplayName, {
        onConnect: () => {
          setSyncConnected(true);
          setSyncBusy(false);
          setSyncRoomName(roomSlug);
          setSyncServerOrigin(origin);
          setNotice(`Connected to live WatchParty room "${roomSlug}".`);
        },
        onDisconnect: () => {
          setSyncConnected(false);
          setSyncBusy(false);
        },
        onError: (message) => {
          setSyncError(message);
          setSyncBusy(false);
        },
        onHostState: (hostState) => {
          applyingRemoteSyncRef.current = true;
          try {
            setPaused(hostState.paused);
            setPlaybackRate(hostState.playbackRate || 1);
            setLoop(Boolean(hostState.loop));
            if (Number.isFinite(hostState.videoTS)) {
              setCurrentTime(hostState.videoTS);
              if (videoRef.current) videoRef.current.currentTime = hostState.videoTS;
            }
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onPlay: () => {
          applyingRemoteSyncRef.current = true;
          try {
            setPaused(false);
            if (videoRef.current?.paused) {
              void videoRef.current.play().catch(() => {});
            }
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onPause: () => {
          applyingRemoteSyncRef.current = true;
          try {
            setPaused(true);
            if (videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
            }
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onSeek: (seconds) => {
          applyingRemoteSyncRef.current = true;
          try {
            setCurrentTime(seconds);
            if (videoRef.current) {
              videoRef.current.currentTime = seconds;
            }
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onPlaybackRate: (rate) => {
          applyingRemoteSyncRef.current = true;
          try {
            setPlaybackRate(rate);
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onLoop: (nextLoop) => {
          applyingRemoteSyncRef.current = true;
          try {
            setLoop(nextLoop);
          } finally {
            applyingRemoteSyncRef.current = false;
          }
        },
        onRoster: (nextRoster) => setSyncRoster(nextRoster),
        onNameMap: (nextNames) => setSyncNameMap(nextNames),
        onChatInit: (messages) => setSyncChat(messages),
        onChatMessage: (message) =>
          setSyncChat((prev) => [...prev.slice(-99), message]),
      });

      syncClientRef.current = client;
    },
    [syncDisplayName],
  );

  const handleCreateAndJoinLiveRoom = useCallback(
    async (origin: string, customRoomName: string) => {
      if (!origin.trim()) {
        setSyncError("Enter a WatchParty server URL first.");
        return;
      }
      setSyncBusy(true);
      setSyncError(null);
      try {
        const created = await createWatchPartyRoom(origin, {
          ...(customRoomName.trim() ? { roomName: customRoomName.trim() } : {}),
        });
        connectLiveRoom(origin, created.name);
        const refreshed = await fetchEmbeddedServerInfo();
        if (refreshed) setServerInfo(refreshed);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : "Could not create live room.");
        setSyncBusy(false);
      }
    },
    [connectLiveRoom],
  );

  const handleLeaveLiveRoom = useCallback(() => {
    syncClientRef.current?.disconnect();
    syncClientRef.current = null;
    setSyncConnected(false);
    setSyncRoomName(null);
    setSyncRoster([]);
    setSyncChat([]);
  }, []);

  const handleToggleLanMode = useCallback(async (enabled: boolean) => {
    setSyncBusy(true);
    setSyncError(null);
    try {
      syncClientRef.current?.disconnect();
      syncClientRef.current = null;
      setSyncConnected(false);
      const updated = await toggleEmbeddedServerLanMode(enabled);
      if (updated) {
        setServerInfo(updated);
        setSyncServerOrigin(updated.origin);
        setNotice(
          enabled
            ? `LAN WatchParty server active on port ${updated.port}.`
            : `WatchParty server restricted to local loopback (${updated.origin}).`,
        );
      }
    } finally {
      setSyncBusy(false);
    }
  }, []);

  // Persist local screening rooms, playlists, subtitles, and timestamped notes to localStorage.
  useEffect(() => {
    saveStoreData(store);
  }, [store]);

  // Revoke object URLs cleanly on unmount.
  useEffect(() => {
    return () => {
      Object.values(blobUrlMapRef.current).forEach((url) =>
        URL.revokeObjectURL(url),
      );
    };
  }, []);

  // Auto-dismiss transient operational notice (e.g. subtitle/JSON import feedback).
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Sync HTMLVideoElement volume and playbackRate whenever local file is active.
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.playbackRate = playbackRate;
    videoEl.volume = volume;
    videoEl.muted = muted;
  }, [playbackRate, volume, muted, activeItem.id, blobUrlMap]);

  // Advance playback clock smoothly for offline built-in demo screenings.
  useEffect(() => {
    if (activeItem.sourceKind !== "demo" || paused) {
      return;
    }
    let lastTick = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const deltaSec = ((now - lastTick) / 1000) * playbackRate;
      lastTick = now;
      setCurrentTime((prev) => {
        const next = prev + deltaSec;
        if (next >= activeItem.duration) {
          if (loop) {
            return 0;
          }
          setPaused(true);
          return activeItem.duration;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeItem.sourceKind, activeItem.duration, paused, playbackRate, loop]);

  const activeCue = useMemo(
    () => findActiveCue(activeItem.cues, currentTime),
    [activeItem.cues, currentTime],
  );

  const notesForVideo = useMemo(
    () => activeRoom.notes.filter((note) => note.videoId === activeItem.id),
    [activeRoom.notes, activeItem.id],
  );

  const localVideoUrl = blobUrlMap[activeItem.id] ?? null;

  const handleSeek = useCallback(
    (seconds: number) => {
      const maxDur = activeItem.duration > 0 ? activeItem.duration : seconds;
      const clamped = Math.max(0, Math.min(maxDur, seconds));
      setCurrentTime(clamped);
      if (activeItem.sourceKind === "local-file" && videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      if (!applyingRemoteSyncRef.current && syncClientRef.current && syncConnected) {
        syncClientRef.current.emitSeek(clamped);
      }
    },
    [activeItem.duration, activeItem.sourceKind, syncConnected],
  );

  const handleTogglePlay = useCallback(() => {
    if (activeItem.sourceKind === "local-file") {
      const videoEl = videoRef.current;
      if (!videoEl) {
        videoInputRef.current?.click();
        return;
      }
      if (videoEl.paused) {
        void videoEl.play().catch(() => {});
        if (!applyingRemoteSyncRef.current && syncClientRef.current && syncConnected) {
          syncClientRef.current.emitPlay();
        }
      } else {
        videoEl.pause();
        if (!applyingRemoteSyncRef.current && syncClientRef.current && syncConnected) {
          syncClientRef.current.emitPause();
        }
      }
      return;
    }

    setPaused((prev) => {
      const nextPaused = !prev;
      if (prev && currentTime >= activeItem.duration - 0.1) {
        setCurrentTime(0);
      }
      if (!applyingRemoteSyncRef.current && syncClientRef.current && syncConnected) {
        if (nextPaused) {
          syncClientRef.current.emitPause();
        } else {
          syncClientRef.current.emitPlay();
        }
      }
      return nextPaused;
    });
  }, [activeItem.sourceKind, activeItem.duration, currentTime, syncConnected]);

  const handleBookmarkMoment = useCallback(() => {
    const text = activeCue
      ? `Bookmarked scene: "${activeCue.text.replace(/\n+/g, " ")}"`
      : `Bookmarked moment at ${formatTimestamp(currentTime)}`;
    setStore(
      (prev) =>
        addReactionNote(prev, prev.activeRoomId, {
          timestamp: currentTime,
          category: "bookmark",
          emoji: "🔖",
          text,
          videoId: activeItem.id,
          videoTitle: activeItem.title,
          sourceCueText: activeCue?.text,
        }).data,
    );
    setSidebarTab("notes");
  }, [activeCue, activeItem.id, activeItem.title, currentTime]);

  // Keyboard shortcuts for theater ergonomics (ignored while typing in inputs).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        handleTogglePlay();
      } else if (event.code === "ArrowLeft") {
        event.preventDefault();
        handleSeek(currentTime - 5);
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        handleSeek(currentTime + 5);
      } else if (event.key.toLowerCase() === "c") {
        setShowSubtitles((prev) => !prev);
      } else if (event.key.toLowerCase() === "b") {
        handleBookmarkMoment();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentTime, handleBookmarkMoment, handleSeek, handleTogglePlay]);

  const attachLocalVideoFile = useCallback(
    (file: File) => {
      const url = URL.createObjectURL(file);
      const cleanTitle = file.name.replace(/\.[^.]+$/, "");

      // If currently on a re-attachable local-file with same filename, reuse its slot & cues.
      if (
        activeItem.sourceKind === "local-file" &&
        !blobUrlMapRef.current[activeItem.id] &&
        activeItem.fileName === file.name
      ) {
        setBlobUrlMap((prev) => ({ ...prev, [activeItem.id]: url }));
        setNotice(`Re-attached local video "${file.name}".`);
        return;
      }

      let createdItemId = "";
      setStore((prev) => {
        const res = addLocalVideoToRoom(prev, prev.activeRoomId, {
          title: cleanTitle,
          fileName: file.name,
          fileSize: file.size,
          activate: true,
        });
        createdItemId = res.item.id;
        return res.data;
      });
      if (createdItemId) {
        setBlobUrlMap((prev) => ({ ...prev, [createdItemId]: url }));
      }
      setCurrentTime(0);
      setPaused(true);
      setSelectedCueIds([]);
      setNotice(`Loaded local video "${file.name}" into queue.`);
    },
    [activeItem],
  );

  const importSubtitleFile = useCallback(async (file: File) => {
    const raw = await file.text();
    const parsed = parseSubtitles(raw);
    if (parsed.length === 0) {
      setNotice(`No valid SRT/VTT cues found in "${file.name}".`);
      return;
    }
    setStore((prev) => {
      const room = getActiveRoom(prev);
      const item = getActiveItem(room);
      return setScreeningItemSubtitles(prev, room.id, item.id, parsed, file.name);
    });
    setSelectedCueIds([]);
    setSidebarTab("subtitles");
    setNotice(`Imported ${parsed.length} subtitle cues from "${file.name}".`);
  }, []);

  const handleDropFiles = useCallback(
    (files: FileList) => {
      Array.from(files).forEach((file) => {
        if (isSubtitleFile(file)) {
          void importSubtitleFile(file);
        } else if (
          file.type.startsWith("video/") ||
          /\.(mp4|webm|mkv|mov|m4v|ogg)$/i.test(file.name)
        ) {
          attachLocalVideoFile(file);
        }
      });
    },
    [attachLocalVideoFile, importSubtitleFile],
  );

  const handleImportJsonFile = async (file: File) => {
    const raw = await file.text();
    const parsed = parseStoreBackupJson(raw);
    if (!parsed) {
      setNotice("Could not import JSON: invalid WatchParty backup format.");
      return;
    }
    setStore(parsed);
    const nextRoom = getActiveRoom(parsed);
    setCurrentTime(nextRoom.lastPlaybackTime || 0);
    setPaused(true);
    setSelectedCueIds([]);
    setNotice(`Restored ${parsed.rooms.length} screening room(s) from backup.`);
  };

  const handlePlayNextInQueue = () => {
    const idx = activeRoom.playlist.findIndex(
      (item) => item.id === activeItem.id,
    );
    if (idx === -1 || activeRoom.playlist.length <= 1) return;
    const nextItem = activeRoom.playlist[(idx + 1) % activeRoom.playlist.length];
    setStore((prev) =>
      selectPlaylistItem(prev, prev.activeRoomId, nextItem.id),
    );
    setCurrentTime(0);
    setPaused(true);
    setSelectedCueIds([]);
  };

  const handleOpenAiWithMode = (mode: AiCompanionMode) => {
    setAiMode(mode);
    setAiPanelOpen(true);
  };

  return (
    <div className="wp-app-shell">
      <TopBar
        rooms={store.rooms}
        activeRoom={activeRoom}
        aiPanelOpen={aiPanelOpen}
        liveSyncConnected={syncConnected}
        liveSyncPeerCount={syncRoster.length}
        onOpenLiveSync={() => setLiveSyncOpen(true)}
        onSelectRoom={(roomId) => {
          setStore((prev) => ({ ...prev, activeRoomId: roomId }));
          const target = store.rooms.find((r) => r.id === roomId);
          setCurrentTime(target?.lastPlaybackTime ?? 0);
          setPaused(true);
          setSelectedCueIds([]);
        }}
        onCreateRoom={(name, description) => {
          setStore((prev) => createScreeningRoom(prev, name, description));
          setCurrentTime(0);
          setPaused(true);
          setSelectedCueIds([]);
        }}
        onDeleteRoom={(roomId) => {
          setStore((prev) => deleteScreeningRoom(prev, roomId));
          setPaused(true);
          setSelectedCueIds([]);
        }}
        onOpenVideoPicker={() => videoInputRef.current?.click()}
        onOpenSubtitlePicker={() => subtitleInputRef.current?.click()}
        onExportJson={() => {
          downloadTextFile(
            `watchparty-rooms-${new Date().toISOString().slice(0, 10)}.json`,
            exportStoreBackupJson(store),
            "application/json",
          );
          setNotice("Exported WatchParty rooms backup JSON.");
        }}
        onImportJsonPicker={() => jsonInputRef.current?.click()}
        onResetDemo={() => {
          const fresh = createInitialStoreData();
          setStore(fresh);
          setCurrentTime(10);
          setPaused(true);
          setSelectedCueIds([]);
          setNotice("Restored built-in offline demo screenings.");
        }}
        onToggleAiPanel={() => setAiPanelOpen((prev) => !prev)}
      />

      {notice && (
        <Alert
          color="blue"
          variant="light"
          withCloseButton
          onClose={() => setNotice(null)}
          py={6}
          px="md"
          radius={0}
          data-testid="app-notice-banner"
        >
          {notice}
        </Alert>
      )}

      <main className="wp-main-layout">
        <TheaterStage
          activeItem={activeItem}
          localVideoUrl={localVideoUrl}
          videoRef={videoRef}
          currentTime={currentTime}
          duration={activeItem.duration}
          paused={paused}
          playbackRate={playbackRate}
          loop={loop}
          muted={muted}
          volume={volume}
          showSubtitles={showSubtitles}
          theaterMode={theaterMode}
          activeCue={activeCue}
          notesForVideo={notesForVideo}
          hasNextInQueue={activeRoom.playlist.length > 1}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onSetPlaybackRate={setPlaybackRate}
          onToggleLoop={() => setLoop((prev) => !prev)}
          onToggleSubtitles={() => setShowSubtitles((prev) => !prev)}
          onToggleMute={() => setMuted((prev) => !prev)}
          onSetVolume={(val) => {
            setVolume(val);
            if (val > 0 && muted) setMuted(false);
          }}
          onToggleTheaterMode={() => setTheaterMode((prev) => !prev)}
          onPlayNext={handlePlayNextInQueue}
          onQuickReaction={(emoji, label) => {
            setStore(
              (prev) =>
                addReactionNote(prev, prev.activeRoomId, {
                  timestamp: currentTime,
                  category: "reaction",
                  emoji,
                  text: label,
                  videoId: activeItem.id,
                  videoTitle: activeItem.title,
                  sourceCueText: activeCue?.text,
                }).data,
            );
            setSidebarTab("notes");
          }}
          onBookmarkMoment={handleBookmarkMoment}
          onOpenAiWithMode={handleOpenAiWithMode}
          onDropFiles={handleDropFiles}
          onOpenVideoPicker={() => videoInputRef.current?.click()}
          onVideoTimeUpdate={setCurrentTime}
          onVideoLoadedMetadata={(dur) => {
            setStore((prev) =>
              updateScreeningItemDuration(prev, prev.activeRoomId, activeItem.id, dur),
            );
          }}
          onVideoEnded={() => {
            setPaused(true);
            if (!loop && activeRoom.playlist.length > 1) {
              handlePlayNextInQueue();
            }
          }}
          onVideoPlayStateChange={setPaused}
        />

        {!theaterMode && (
          <ScreeningSidebar
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            activeItem={activeItem}
            activeCueId={activeCue?.id ?? null}
            selectedCueIds={selectedCueIds}
            currentTime={currentTime}
            playlist={activeRoom.playlist}
            notes={activeRoom.notes}
            onSeek={handleSeek}
            onToggleCueSelect={(cueId) => {
              setSelectedCueIds((prev) =>
                prev.includes(cueId)
                  ? prev.filter((id) => id !== cueId)
                  : [...prev, cueId],
              );
            }}
            onClearCueSelection={() => setSelectedCueIds([])}
            onTranslateSelected={() => handleOpenAiWithMode("translate")}
            onOpenSubtitlePicker={() => subtitleInputRef.current?.click()}
            onPasteSubtitles={(rawText, label) => {
              const parsed = parseSubtitles(rawText);
              if (parsed.length === 0) {
                setNotice("No valid SRT or VTT cues detected in pasted text.");
                return;
              }
              setStore((prev) =>
                setScreeningItemSubtitles(
                  prev,
                  prev.activeRoomId,
                  activeItem.id,
                  parsed,
                  label,
                ),
              );
              setSelectedCueIds([]);
              setNotice(`Loaded ${parsed.length} pasted subtitle cues.`);
            }}
            onAddNote={(category: NoteCategory, text: string) => {
              setStore(
                (prev) =>
                  addReactionNote(prev, prev.activeRoomId, {
                    timestamp: currentTime,
                    category,
                    text,
                    videoId: activeItem.id,
                    videoTitle: activeItem.title,
                    sourceCueText: activeCue?.text,
                  }).data,
              );
            }}
            onDeleteNote={(noteId) => {
              setStore((prev) =>
                deleteReactionNote(prev, prev.activeRoomId, noteId),
              );
            }}
            onExportNotesMarkdown={() => {
              downloadTextFile(
                `${activeRoom.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-notes.md`,
                exportRoomNotesMarkdown(activeRoom),
                "text/markdown",
              );
              setNotice("Exported room notes as Markdown.");
            }}
            onSelectPlaylistItem={(itemId) => {
              setStore((prev) =>
                selectPlaylistItem(prev, prev.activeRoomId, itemId),
              );
              setCurrentTime(0);
              setPaused(true);
              setSelectedCueIds([]);
            }}
            onMovePlaylistItem={(fromIndex, toIndex) => {
              setStore((prev) =>
                reorderPlaylistItem(prev, prev.activeRoomId, fromIndex, toIndex),
              );
            }}
            onRemovePlaylistItem={(itemId) => {
              setStore((prev) =>
                removePlaylistItem(prev, prev.activeRoomId, itemId),
              );
              setSelectedCueIds([]);
            }}
            onOpenVideoPicker={() => videoInputRef.current?.click()}
          />
        )}

        {aiPanelOpen && (
          <FilmCompanionDrawer
            mode={aiMode}
            onModeChange={setAiMode}
            roomName={activeRoom.name}
            videoTitle={activeItem.title}
            currentTime={currentTime}
            cues={activeItem.cues}
            selectedCueIds={selectedCueIds}
            notes={activeRoom.notes}
            onClose={() => setAiPanelOpen(false)}
            onSaveCompanionNote={({ category, text, emoji, sourceCueText }) => {
              setStore(
                (prev) =>
                  addReactionNote(prev, prev.activeRoomId, {
                    timestamp: currentTime,
                    category,
                    emoji,
                    text,
                    videoId: activeItem.id,
                    videoTitle: activeItem.title,
                    sourceCueText,
                  }).data,
              );
              setSidebarTab("notes");
            }}
          />
        )}
      </main>

      <LiveSyncModal
        opened={liveSyncOpen}
        onClose={() => setLiveSyncOpen(false)}
        serverInfo={serverInfo}
        connected={syncConnected}
        activeRoomName={syncRoomName}
        activeServerOrigin={syncServerOrigin}
        displayName={syncDisplayName}
        roster={syncRoster}
        nameMap={syncNameMap}
        chatMessages={syncChat}
        syncError={syncError}
        busy={syncBusy}
        onChangeDisplayName={(next) => {
          setSyncDisplayName(next);
          syncClientRef.current?.setName(next);
        }}
        onCreateAndJoinRoom={(origin, customName) =>
          void handleCreateAndJoinLiveRoom(origin, customName)
        }
        onJoinRoom={(origin, roomSlug) => connectLiveRoom(origin, roomSlug)}
        onLeaveRoom={handleLeaveLiveRoom}
        onToggleLanMode={(enabled) => void handleToggleLanMode(enabled)}
        onSendChat={(text) => syncClientRef.current?.sendChat(text)}
      />

      {/* Hidden local file inputs */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mkv,.mov,.ogg"
        style={{ display: "none" }}
        data-testid="video-file-input"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) attachLocalVideoFile(file);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={subtitleInputRef}
        type="file"
        accept=".srt,.vtt,text/vtt,application/x-subrip"
        style={{ display: "none" }}
        data-testid="subtitle-file-input"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) void importSubtitleFile(file);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: "none" }}
        data-testid="json-file-input"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) void handleImportJsonFile(file);
          e.currentTarget.value = "";
        }}
      />
    </div>
  );
};
