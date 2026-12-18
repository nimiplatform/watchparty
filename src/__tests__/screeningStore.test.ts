import { describe, expect, it } from "vitest";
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
  setScreeningItemSubtitles,
  WATCHPARTY_STORAGE_KEY,
} from "../store/screeningStore";
import { parseSubtitles } from "../utils/subtitles";

describe("Screening room, playlist, and notes local store", () => {
  it("boots into a ready offline demo screening room and persists to localStorage", () => {
    const initial = loadStoreData();
    const room = getActiveRoom(initial);
    const active = getActiveItem(room);

    expect(room.name).toBe("Midnight Film Club");
    expect(active.sourceKind).toBe("demo");
    expect(active.cues.length).toBeGreaterThan(5);
    expect(room.notes.length).toBeGreaterThan(0);

    const updated = createScreeningRoom(
      initial,
      "Weekend Sci-Fi",
      "Classic shorts",
    );
    saveStoreData(updated);

    const reloaded = loadStoreData();
    expect(reloaded.rooms).toHaveLength(2);
    expect(getActiveRoom(reloaded).name).toBe("Weekend Sci-Fi");
  });

  it("manages playlists, imported subtitles, timestamped notes, and JSON backup roundtrips", () => {
    let store = createInitialStoreData();
    const roomId = store.activeRoomId;

    const added = addLocalVideoToRoom(store, roomId, {
      title: "Chinatown Reel",
      fileName: "chinatown.mp4",
      fileSize: 1024 * 1024 * 50,
      duration: 240,
    });
    store = added.data;
    expect(getActiveItem(getActiveRoom(store)).title).toBe("Chinatown Reel");

    const importedCues = parseSubtitles(
      "1\n00:00:05,000 --> 00:00:10,000\nForget it, Jake.",
    );
    store = setScreeningItemSubtitles(
      store,
      roomId,
      added.item.id,
      importedCues,
      "chinatown.srt",
    );
    expect(getActiveItem(getActiveRoom(store)).cues).toHaveLength(1);

    // Reorder newly added video to top of queue
    const currentPlaylistLen = getActiveRoom(store).playlist.length;
    store = reorderPlaylistItem(store, roomId, currentPlaylistLen - 1, 0);
    expect(getActiveRoom(store).playlist[0].id).toBe(added.item.id);

    // Add bilingual note & export markdown
    const noted = addReactionNote(store, roomId, {
      timestamp: 8,
      category: "bilingual",
      emoji: "🌐",
      text: "Forget it, Jake. -> 算了吧，杰克。",
      videoId: added.item.id,
      videoTitle: added.item.title,
      sourceCueText: "Forget it, Jake.",
    });
    store = noted.data;

    const md = exportRoomNotesMarkdown(getActiveRoom(store));
    expect(md).toContain("[00:08]");
    expect(md).toContain("BILINGUAL");
    expect(md).toContain("算了吧，杰克。");

    // Export and re-import JSON backup
    const json = exportStoreBackupJson(store);
    const restored = parseStoreBackupJson(json);
    expect(restored).not.toBeNull();
    expect(getActiveRoom(restored!).notes[0].text).toContain("算了吧，杰克。");

    // Reject malformed JSON backups gracefully
    expect(parseStoreBackupJson("not-json")).toBeNull();
    expect(parseStoreBackupJson('{"version": 99, "rooms": []}')).toBeNull();

    // Delete note & remove item safely
    store = deleteReactionNote(store, roomId, noted.note.id);
    store = removePlaylistItem(store, roomId, added.item.id);
    expect(getActiveRoom(store).playlist.some((i) => i.id === added.item.id)).toBe(
      false,
    );

    // Deleting the sole room is a safe no-op
    expect(deleteScreeningRoom(store, roomId).rooms).toHaveLength(1);
  });

  it("recovers cleanly when localStorage holds corrupted JSON", () => {
    window.localStorage.setItem(WATCHPARTY_STORAGE_KEY, "{broken json");
    const recovered = loadStoreData();
    expect(recovered.rooms).toHaveLength(1);
    expect(getActiveRoom(recovered).playlist.length).toBeGreaterThan(0);
  });
});
