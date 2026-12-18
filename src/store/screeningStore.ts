import {
  createDefaultScreeningRoom,
  createDemoScreeningItems,
} from "../data/demoScreenings";
import type {
  NoteCategory,
  ReactionNote,
  ScreeningItem,
  ScreeningRoom,
  SubtitleCue,
  WatchPartyStoreData,
} from "../types/screening";
import { formatTimestamp } from "../utils/subtitles";

export const WATCHPARTY_STORAGE_KEY = "watchparty-nimi-screening-store-v1";

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createInitialStoreData(): WatchPartyStoreData {
  const defaultRoom = createDefaultScreeningRoom();
  return {
    version: 1,
    activeRoomId: defaultRoom.id,
    rooms: [defaultRoom],
  };
}

function isValidCue(value: unknown): value is SubtitleCue {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.index === "number" &&
    typeof candidate.startTime === "number" &&
    typeof candidate.endTime === "number" &&
    typeof candidate.text === "string"
  );
}

function isValidScreeningItem(value: unknown): value is ScreeningItem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    (candidate.sourceKind === "demo" || candidate.sourceKind === "local-file") &&
    typeof candidate.duration === "number" &&
    typeof candidate.subtitleLabel === "string" &&
    Array.isArray(candidate.cues) &&
    candidate.cues.every(isValidCue)
  );
}

function isValidReactionNote(value: unknown): value is ReactionNote {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.timestamp === "number" &&
    typeof candidate.category === "string" &&
    typeof candidate.text === "string" &&
    typeof candidate.videoId === "string" &&
    typeof candidate.videoTitle === "string" &&
    typeof candidate.createdAt === "string"
  );
}

function isValidRoom(value: unknown): value is ScreeningRoom {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.activeItemId === "string" &&
    Array.isArray(candidate.playlist) &&
    candidate.playlist.length > 0 &&
    candidate.playlist.every(isValidScreeningItem) &&
    Array.isArray(candidate.notes) &&
    candidate.notes.every(isValidReactionNote)
  );
}

export function validateStoreData(value: unknown): WatchPartyStoreData | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const candidate = value as Record<string, unknown>;
  if (candidate.version !== 1 || !Array.isArray(candidate.rooms)) {
    return null;
  }
  const validRooms = candidate.rooms.filter(isValidRoom);
  if (validRooms.length === 0) {
    return null;
  }
  const activeRoomId =
    typeof candidate.activeRoomId === "string" &&
    validRooms.some((room) => room.id === candidate.activeRoomId)
      ? candidate.activeRoomId
      : validRooms[0].id;

  return {
    version: 1,
    activeRoomId,
    rooms: validRooms.map((room) => ({
      ...room,
      description: typeof room.description === "string" ? room.description : "",
      lastPlaybackTime:
        typeof room.lastPlaybackTime === "number" &&
        Number.isFinite(room.lastPlaybackTime)
          ? Math.max(0, room.lastPlaybackTime)
          : 0,
      activeItemId: room.playlist.some((item) => item.id === room.activeItemId)
        ? room.activeItemId
        : room.playlist[0].id,
    })),
  };
}

export function loadStoreData(
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): WatchPartyStoreData {
  if (!storage) {
    return createInitialStoreData();
  }
  try {
    const raw = storage.getItem(WATCHPARTY_STORAGE_KEY);
    if (!raw) {
      return createInitialStoreData();
    }
    const parsed = JSON.parse(raw) as unknown;
    return validateStoreData(parsed) ?? createInitialStoreData();
  } catch {
    return createInitialStoreData();
  }
}

export function saveStoreData(
  data: WatchPartyStoreData,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(WATCHPARTY_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore localStorage quota failures gracefully.
  }
}

export function exportStoreBackupJson(data: WatchPartyStoreData): string {
  return JSON.stringify(data, null, 2);
}

export function parseStoreBackupJson(rawJson: string): WatchPartyStoreData | null {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    return validateStoreData(parsed);
  } catch {
    return null;
  }
}

export function getActiveRoom(data: WatchPartyStoreData): ScreeningRoom {
  return (
    data.rooms.find((room) => room.id === data.activeRoomId) ?? data.rooms[0]
  );
}

export function getActiveItem(room: ScreeningRoom): ScreeningItem {
  return (
    room.playlist.find((item) => item.id === room.activeItemId) ??
    room.playlist[0]
  );
}

function updateRoom(
  data: WatchPartyStoreData,
  roomId: string,
  updater: (room: ScreeningRoom) => ScreeningRoom,
): WatchPartyStoreData {
  const now = new Date().toISOString();
  return {
    ...data,
    rooms: data.rooms.map((room) =>
      room.id === roomId ? { ...updater(room), updatedAt: now } : room,
    ),
  };
}

export function createScreeningRoom(
  data: WatchPartyStoreData,
  name: string,
  description = "Personal screening room",
): WatchPartyStoreData {
  const trimmedName = name.trim() || `Screening Room ${data.rooms.length + 1}`;
  const now = new Date().toISOString();
  const demoItems = createDemoScreeningItems();
  const newRoom: ScreeningRoom = {
    id: createId("room"),
    name: trimmedName,
    description: description.trim(),
    activeItemId: demoItems[0].id,
    playlist: demoItems,
    notes: [],
    lastPlaybackTime: 0,
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...data,
    activeRoomId: newRoom.id,
    rooms: [newRoom, ...data.rooms],
  };
}

export function renameScreeningRoom(
  data: WatchPartyStoreData,
  roomId: string,
  newName: string,
): WatchPartyStoreData {
  const trimmed = newName.trim();
  if (!trimmed) return data;
  return updateRoom(data, roomId, (room) => ({
    ...room,
    name: trimmed,
  }));
}

export function deleteScreeningRoom(
  data: WatchPartyStoreData,
  roomId: string,
): WatchPartyStoreData {
  if (data.rooms.length <= 1) {
    return data;
  }
  const remaining = data.rooms.filter((room) => room.id !== roomId);
  if (remaining.length === 0) {
    return createInitialStoreData();
  }
  return {
    ...data,
    activeRoomId:
      data.activeRoomId === roomId ? remaining[0].id : data.activeRoomId,
    rooms: remaining,
  };
}

export function addLocalVideoToRoom(
  data: WatchPartyStoreData,
  roomId: string,
  input: {
    readonly title: string;
    readonly fileName: string;
    readonly fileSize: number;
    readonly duration?: number;
    readonly activate?: boolean;
  },
): { readonly data: WatchPartyStoreData; readonly item: ScreeningItem } {
  const item: ScreeningItem = {
    id: createId("video"),
    title: input.title.trim() || input.fileName,
    sourceKind: "local-file",
    duration: input.duration ?? 0,
    subtitleLabel: "No subtitles loaded",
    cues: [],
    fileName: input.fileName,
    fileSize: input.fileSize,
    addedAt: new Date().toISOString(),
  };

  const nextData = updateRoom(data, roomId, (room) => ({
    ...room,
    playlist: [...room.playlist, item],
    activeItemId: input.activate === false ? room.activeItemId : item.id,
    lastPlaybackTime: input.activate === false ? room.lastPlaybackTime : 0,
  }));

  return { data: nextData, item };
}

export function updateScreeningItemDuration(
  data: WatchPartyStoreData,
  roomId: string,
  itemId: string,
  duration: number,
): WatchPartyStoreData {
  if (!Number.isFinite(duration) || duration <= 0) {
    return data;
  }
  return updateRoom(data, roomId, (room) => ({
    ...room,
    playlist: room.playlist.map((item) =>
      item.id === itemId ? { ...item, duration } : item,
    ),
  }));
}

export function setScreeningItemSubtitles(
  data: WatchPartyStoreData,
  roomId: string,
  itemId: string,
  cues: readonly SubtitleCue[],
  subtitleLabel: string,
): WatchPartyStoreData {
  return updateRoom(data, roomId, (room) => ({
    ...room,
    playlist: room.playlist.map((item) =>
      item.id === itemId
        ? {
            ...item,
            cues: [...cues],
            subtitleLabel,
          }
        : item,
    ),
  }));
}

export function reorderPlaylistItem(
  data: WatchPartyStoreData,
  roomId: string,
  fromIndex: number,
  toIndex: number,
): WatchPartyStoreData {
  return updateRoom(data, roomId, (room) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= room.playlist.length ||
      toIndex >= room.playlist.length ||
      fromIndex === toIndex
    ) {
      return room;
    }
    const nextPlaylist = [...room.playlist];
    const [moved] = nextPlaylist.splice(fromIndex, 1);
    nextPlaylist.splice(toIndex, 0, moved);
    return {
      ...room,
      playlist: nextPlaylist,
    };
  });
}

export function removePlaylistItem(
  data: WatchPartyStoreData,
  roomId: string,
  itemId: string,
): WatchPartyStoreData {
  return updateRoom(data, roomId, (room) => {
    if (room.playlist.length <= 1) {
      return room;
    }
    const nextPlaylist = room.playlist.filter((item) => item.id !== itemId);
    const nextActiveItemId =
      room.activeItemId === itemId ? nextPlaylist[0].id : room.activeItemId;
    return {
      ...room,
      playlist: nextPlaylist,
      activeItemId: nextActiveItemId,
      lastPlaybackTime: room.activeItemId === itemId ? 0 : room.lastPlaybackTime,
    };
  });
}

export function selectPlaylistItem(
  data: WatchPartyStoreData,
  roomId: string,
  itemId: string,
): WatchPartyStoreData {
  return updateRoom(data, roomId, (room) => {
    if (!room.playlist.some((item) => item.id === itemId)) {
      return room;
    }
    return {
      ...room,
      activeItemId: itemId,
      lastPlaybackTime: 0,
    };
  });
}

export function addReactionNote(
  data: WatchPartyStoreData,
  roomId: string,
  input: {
    readonly timestamp: number;
    readonly category: NoteCategory;
    readonly text: string;
    readonly emoji?: string;
    readonly videoId: string;
    readonly videoTitle: string;
    readonly sourceCueText?: string;
  },
): { readonly data: WatchPartyStoreData; readonly note: ReactionNote } {
  const note: ReactionNote = {
    id: createId("note"),
    timestamp: Math.max(0, input.timestamp),
    category: input.category,
    text: input.text.trim(),
    emoji: input.emoji,
    videoId: input.videoId,
    videoTitle: input.videoTitle,
    sourceCueText: input.sourceCueText,
    createdAt: new Date().toISOString(),
  };

  const nextData = updateRoom(data, roomId, (room) => ({
    ...room,
    notes: [note, ...room.notes],
  }));

  return { data: nextData, note };
}

export function deleteReactionNote(
  data: WatchPartyStoreData,
  roomId: string,
  noteId: string,
): WatchPartyStoreData {
  return updateRoom(data, roomId, (room) => ({
    ...room,
    notes: room.notes.filter((note) => note.id !== noteId),
  }));
}

export function exportRoomNotesMarkdown(room: ScreeningRoom): string {
  const header = `# ${room.name} — Film Club Notes\n\n`;
  if (room.notes.length === 0) {
    return `${header}_No timestamped notes recorded yet._\n`;
  }
  const ordered = [...room.notes].sort((a, b) => a.timestamp - b.timestamp);
  const lines = ordered.map((note) => {
    const tag = note.category.toUpperCase();
    const emojiPrefix = note.emoji ? `${note.emoji} ` : "";
    const quote = note.sourceCueText
      ? `\n  > ${note.sourceCueText.replace(/\n+/g, " / ")}`
      : "";
    return `- **[${formatTimestamp(note.timestamp)}]** (${tag} · ${note.videoTitle}) ${emojiPrefix}${note.text}${quote}`;
  });
  return `${header}${lines.join("\n\n")}\n`;
}
