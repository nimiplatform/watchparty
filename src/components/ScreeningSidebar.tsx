import React, { useMemo, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  SegmentedControl,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconBookmark,
  IconClipboardText,
  IconDownload,
  IconFileUpload,
  IconLanguage,
  IconList,
  IconMessageDots,
  IconPlayerPlay,
  IconSearch,
  IconSend,
  IconSubtitles,
  IconTrash,
  IconVideoPlus,
} from "@tabler/icons-react";
import type {
  NoteCategory,
  ReactionNote,
  ScreeningItem,
  SubtitleCue,
} from "../types/screening";
import { formatTimestamp } from "../utils/subtitles";

export type SidebarTab = "subtitles" | "notes" | "queue";

interface ScreeningSidebarProps {
  readonly activeTab: SidebarTab;
  readonly onTabChange: (tab: SidebarTab) => void;
  readonly activeItem: ScreeningItem;
  readonly activeCueId: string | null;
  readonly selectedCueIds: readonly string[];
  readonly currentTime: number;
  readonly playlist: readonly ScreeningItem[];
  readonly notes: readonly ReactionNote[];
  readonly onSeek: (seconds: number) => void;
  readonly onToggleCueSelect: (cueId: string) => void;
  readonly onClearCueSelection: () => void;
  readonly onTranslateSelected: () => void;
  readonly onOpenSubtitlePicker: () => void;
  readonly onPasteSubtitles: (rawText: string, label: string) => void;
  readonly onAddNote: (category: NoteCategory, text: string) => void;
  readonly onDeleteNote: (noteId: string) => void;
  readonly onExportNotesMarkdown: () => void;
  readonly onSelectPlaylistItem: (itemId: string) => void;
  readonly onMovePlaylistItem: (fromIndex: number, toIndex: number) => void;
  readonly onRemovePlaylistItem: (itemId: string) => void;
  readonly onOpenVideoPicker: () => void;
}

const NOTE_BADGE_COLOR: Record<NoteCategory, string> = {
  bookmark: "yellow",
  reaction: "blue",
  bilingual: "teal",
  discussion: "grape",
};

export const ScreeningSidebar: React.FC<ScreeningSidebarProps> = ({
  activeTab,
  onTabChange,
  activeItem,
  activeCueId,
  selectedCueIds,
  currentTime,
  playlist,
  notes,
  onSeek,
  onToggleCueSelect,
  onClearCueSelection,
  onTranslateSelected,
  onOpenSubtitlePicker,
  onPasteSubtitles,
  onAddNote,
  onDeleteNote,
  onExportNotesMarkdown,
  onSelectPlaylistItem,
  onMovePlaylistItem,
  onRemovePlaylistItem,
  onOpenVideoPicker,
}) => {
  const [cueQuery, setCueQuery] = useState("");
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteSubtitleText, setPasteSubtitleText] = useState("");
  const [pasteSubtitleLabel, setPasteSubtitleLabel] = useState("Pasted Subtitles");

  const [noteFilter, setNoteFilter] = useState<"all" | NoteCategory>("all");
  const [noteCategory, setNoteCategory] = useState<NoteCategory>("reaction");
  const [noteDraft, setNoteDraft] = useState("");

  const filteredCues = useMemo(() => {
    const q = cueQuery.trim().toLowerCase();
    if (!q) return activeItem.cues;
    return activeItem.cues.filter(
      (cue) =>
        cue.text.toLowerCase().includes(q) ||
        formatTimestamp(cue.startTime).includes(q),
    );
  }, [activeItem.cues, cueQuery]);

  const filteredNotes = useMemo(() => {
    if (noteFilter === "all") return notes;
    return notes.filter((note) => note.category === noteFilter);
  }, [notes, noteFilter]);

  const selectedSet = useMemo(() => new Set(selectedCueIds), [selectedCueIds]);

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    onAddNote(noteCategory, trimmed);
    setNoteDraft("");
  };

  const handleApplyPastedSubtitles = () => {
    if (!pasteSubtitleText.trim()) return;
    onPasteSubtitles(pasteSubtitleText, pasteSubtitleLabel.trim() || "Pasted Subtitles");
    setPasteSubtitleText("");
    setPasteModalOpen(false);
  };

  return (
    <aside className="wp-sidebar" aria-label="Screening room sidebar">
      <Tabs
        value={activeTab}
        onChange={(value) => onTabChange((value as SidebarTab) ?? "subtitles")}
        style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}
      >
        <Tabs.List grow px="xs" pt="xs">
          <Tabs.Tab
            value="subtitles"
            leftSection={<IconSubtitles size={15} />}
            data-testid="tab-subtitles"
          >
            Subtitles
          </Tabs.Tab>
          <Tabs.Tab
            value="notes"
            leftSection={<IconMessageDots size={15} />}
            rightSection={
              <Badge size="xs" circle variant="light">
                {notes.length}
              </Badge>
            }
            data-testid="tab-notes"
          >
            Notes
          </Tabs.Tab>
          <Tabs.Tab
            value="queue"
            leftSection={<IconList size={15} />}
            rightSection={
              <Badge size="xs" circle variant="light" color="gray">
                {playlist.length}
              </Badge>
            }
            data-testid="tab-queue"
          >
            Queue
          </Tabs.Tab>
        </Tabs.List>

        {/* SUBTITLES TRANSCRIPT TAB */}
        <Tabs.Panel
          value="subtitles"
          style={{
            flex: 1,
            minHeight: 0,
            display: activeTab === "subtitles" ? "flex" : "none",
            flexDirection: "column",
            padding: "10px 12px",
            gap: "8px",
          }}
        >
          <Group gap={6} wrap="nowrap">
            <TextInput
              size="xs"
              placeholder="Search transcript..."
              leftSection={<IconSearch size={14} />}
              value={cueQuery}
              onChange={(e) => setCueQuery(e.currentTarget.value)}
              style={{ flex: 1 }}
              data-testid="subtitle-search-input"
            />
            <Tooltip label="Import .srt or .vtt file">
              <ActionIcon
                size="md"
                variant="light"
                color="grape"
                onClick={onOpenSubtitlePicker}
                aria-label="Import subtitle file"
              >
                <IconFileUpload size={15} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Paste raw SRT or VTT text">
              <ActionIcon
                size="md"
                variant="light"
                color="gray"
                onClick={() => setPasteModalOpen(true)}
                data-testid="paste-subtitles-btn"
                aria-label="Paste subtitles"
              >
                <IconClipboardText size={15} />
              </ActionIcon>
            </Tooltip>
          </Group>

          <Group justify="space-between" gap="xs">
            <Text size="xs" c="dimmed" lineClamp={1}>
              {activeItem.subtitleLabel}
            </Text>
            {selectedCueIds.length > 0 && (
              <Group gap={4}>
                <Button
                  size="compact-xs"
                  variant="light"
                  color="teal"
                  leftSection={<IconLanguage size={13} />}
                  onClick={onTranslateSelected}
                  data-testid="translate-selected-cues-btn"
                >
                  Translate ({selectedCueIds.length})
                </Button>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="gray"
                  onClick={onClearCueSelection}
                >
                  Clear
                </Button>
              </Group>
            )}
          </Group>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              paddingRight: "2px",
            }}
            data-testid="subtitle-cue-list"
          >
            {filteredCues.length === 0 ? (
              <Stack align="center" justify="center" py="xl" gap="xs">
                <Text size="sm" c="dimmed" ta="center">
                  {activeItem.cues.length === 0
                    ? "No subtitles loaded for this screening yet."
                    : "No subtitle lines match your filter."}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  color="grape"
                  leftSection={<IconFileUpload size={14} />}
                  onClick={onOpenSubtitlePicker}
                >
                  Import .srt / .vtt
                </Button>
              </Stack>
            ) : (
              filteredCues.map((cue: SubtitleCue) => {
                const isActive = cue.id === activeCueId;
                const isSelected = selectedSet.has(cue.id);
                return (
                  <div
                    key={cue.id}
                    className={`wp-cue-row ${isActive ? "wp-cue-active" : ""} ${isSelected ? "wp-cue-selected" : ""}`}
                    onClick={() => onSeek(cue.startTime)}
                    data-testid={`subtitle-cue-${cue.index}`}
                  >
                    <Checkbox
                      size="xs"
                      mt={2}
                      checked={isSelected}
                      aria-label={`Select cue ${cue.index}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleCueSelect(cue.id)}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Group gap={6} mb={2}>
                        <Badge
                          size="xs"
                          variant={isActive ? "filled" : "light"}
                          color={isActive ? "blue" : "gray"}
                          ff="monospace"
                        >
                          {formatTimestamp(cue.startTime)}
                        </Badge>
                        {isActive && (
                          <Text size="10px" fw={700} c="blue.3">
                            NOW
                          </Text>
                        )}
                      </Group>
                      <Text size="xs" lh={1.45} style={{ whiteSpace: "pre-line" }}>
                        {cue.text}
                      </Text>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Tabs.Panel>

        {/* FILM CLUB NOTES & BOOKMARKS TAB */}
        <Tabs.Panel
          value="notes"
          style={{
            flex: 1,
            minHeight: 0,
            display: activeTab === "notes" ? "flex" : "none",
            flexDirection: "column",
            padding: "10px 12px",
            gap: "8px",
          }}
        >
          <Group justify="space-between" gap={6} wrap="nowrap">
            <SegmentedControl
              size="xs"
              value={noteFilter}
              onChange={(val) => setNoteFilter(val as "all" | NoteCategory)}
              data={[
                { label: "All", value: "all" },
                { label: "Marks", value: "bookmark" },
                { label: "Bilingual", value: "bilingual" },
                { label: "Club", value: "discussion" },
              ]}
              style={{ flex: 1 }}
            />
            <Tooltip label="Export room notes as Markdown">
              <ActionIcon
                size="md"
                variant="subtle"
                color="gray"
                onClick={onExportNotesMarkdown}
                aria-label="Export notes as Markdown"
              >
                <IconDownload size={15} />
              </ActionIcon>
            </Tooltip>
          </Group>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              paddingRight: "2px",
            }}
            data-testid="notes-list"
          >
            {filteredNotes.length === 0 ? (
              <Text size="sm" c="dimmed" ta="center" py="xl">
                No notes in this view yet. Add a timestamped reaction below or save
                a bilingual note from AI Film Companion.
              </Text>
            ) : (
              filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className="wp-note-card"
                  data-testid="reaction-note-card"
                >
                  <Group justify="space-between" gap="xs">
                    <Group gap={6}>
                      <Badge
                        size="xs"
                        color="blue"
                        variant="light"
                        ff="monospace"
                        style={{ cursor: "pointer" }}
                        onClick={() => onSeek(note.timestamp)}
                        title="Jump to timestamp"
                      >
                        @ {formatTimestamp(note.timestamp)}
                      </Badge>
                      <Badge
                        size="xs"
                        variant="light"
                        color={NOTE_BADGE_COLOR[note.category]}
                      >
                        {note.emoji ? `${note.emoji} ` : ""}
                        {note.category}
                      </Badge>
                    </Group>
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="gray"
                      aria-label="Delete note"
                      onClick={() => onDeleteNote(note.id)}
                    >
                      <IconTrash size={13} />
                    </ActionIcon>
                  </Group>

                  {note.sourceCueText && (
                    <Text
                      size="11px"
                      c="dimmed"
                      lineClamp={2}
                      style={{
                        borderLeft: "2px solid rgba(33,133,208,0.5)",
                        paddingLeft: "8px",
                      }}
                    >
                      {note.sourceCueText}
                    </Text>
                  )}

                  <Text
                    size="xs"
                    lh={1.55}
                    style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                  >
                    {note.text}
                  </Text>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleNoteSubmit}>
            <Stack gap={6} pt={6} style={{ borderTop: "1px solid var(--wp-border)" }}>
              <Group justify="space-between" gap={6}>
                <Group gap={4}>
                  <IconBookmark size={13} color="#f5b942" />
                  <Text size="xs" c="dimmed" ff="monospace">
                    Tagging @ {formatTimestamp(currentTime)}
                  </Text>
                </Group>
                <SegmentedControl
                  size="xs"
                  value={noteCategory}
                  onChange={(val) => setNoteCategory(val as NoteCategory)}
                  data={[
                    { label: "Reaction", value: "reaction" },
                    { label: "Bookmark", value: "bookmark" },
                    { label: "Club", value: "discussion" },
                  ]}
                />
              </Group>
              <Group gap={6} wrap="nowrap">
                <TextInput
                  size="xs"
                  placeholder="Write a timestamped film club note..."
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.currentTarget.value)}
                  style={{ flex: 1 }}
                  data-testid="note-input"
                />
                <ActionIcon
                  type="submit"
                  size="md"
                  variant="filled"
                  color="blue"
                  data-testid="add-note-btn"
                  aria-label="Add timestamped note"
                >
                  <IconSend size={14} />
                </ActionIcon>
              </Group>
            </Stack>
          </form>
        </Tabs.Panel>

        {/* SCREENING QUEUE / PLAYLIST TAB */}
        <Tabs.Panel
          value="queue"
          style={{
            flex: 1,
            minHeight: 0,
            display: activeTab === "queue" ? "flex" : "none",
            flexDirection: "column",
            padding: "10px 12px",
            gap: "8px",
          }}
        >
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              Screening Queue ({playlist.length})
            </Text>
            <Button
              size="compact-xs"
              variant="light"
              color="blue"
              leftSection={<IconVideoPlus size={14} />}
              onClick={onOpenVideoPicker}
            >
              Add Local Video
            </Button>
          </Group>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
            data-testid="playlist-list"
          >
            {playlist.map((item, idx) => {
              const isCurrent = item.id === activeItem.id;
              return (
                <div
                  key={item.id}
                  className="wp-note-card"
                  style={{
                    borderColor: isCurrent
                      ? "rgba(33,133,208,0.65)"
                      : undefined,
                  }}
                >
                  <Group justify="space-between" gap="xs" wrap="nowrap">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Group gap={6} mb={2}>
                        <Badge
                          size="xs"
                          color={isCurrent ? "green" : "gray"}
                          variant={isCurrent ? "filled" : "light"}
                        >
                          {isCurrent ? "SCREENING" : `#${idx + 1}`}
                        </Badge>
                        <Text size="xs" c="dimmed" ff="monospace">
                          {item.duration > 0
                            ? formatTimestamp(item.duration)
                            : "--:--"}
                        </Text>
                      </Group>
                      <Text size="xs" fw={600} lineClamp={1}>
                        {item.title}
                      </Text>
                      <Text size="11px" c="dimmed">
                        {item.sourceKind === "demo"
                          ? "Offline Demo Reel"
                          : "Local Video File"}{" "}
                        · {item.cues.length} cues
                      </Text>
                    </div>

                    <Group gap={2} wrap="nowrap">
                      {!isCurrent && (
                        <Tooltip label="Screen now">
                          <ActionIcon
                            size="sm"
                            variant="light"
                            color="blue"
                            onClick={() => onSelectPlaylistItem(item.id)}
                            aria-label={`Play ${item.title}`}
                          >
                            <IconPlayerPlay size={14} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        disabled={idx === 0}
                        onClick={() => onMovePlaylistItem(idx, idx - 1)}
                        aria-label={`Move ${item.title} up`}
                      >
                        <IconArrowUp size={14} />
                      </ActionIcon>
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        disabled={idx === playlist.length - 1}
                        onClick={() => onMovePlaylistItem(idx, idx + 1)}
                        aria-label={`Move ${item.title} down`}
                      >
                        <IconArrowDown size={14} />
                      </ActionIcon>
                      {playlist.length > 1 && (
                        <ActionIcon
                          size="sm"
                          variant="subtle"
                          color="red"
                          onClick={() => onRemovePlaylistItem(item.id)}
                          aria-label={`Remove ${item.title}`}
                        >
                          <IconTrash size={14} />
                        </ActionIcon>
                      )}
                    </Group>
                  </Group>
                </div>
              );
            })}
          </div>
        </Tabs.Panel>
      </Tabs>

      {/* Paste Raw SRT / VTT Modal */}
      <Modal
        opened={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        title="Paste .srt or .vtt Subtitles"
        centered
        size="md"
      >
        <Stack gap="sm">
          <TextInput
            label="Track label"
            value={pasteSubtitleLabel}
            onChange={(e) => setPasteSubtitleLabel(e.currentTarget.value)}
          />
          <Textarea
            label="Subtitle text (SRT or WebVTT)"
            placeholder={"1\n00:00:01,000 --> 00:00:04,500\nWelcome to the screening room."}
            minRows={7}
            value={pasteSubtitleText}
            onChange={(e) => setPasteSubtitleText(e.currentTarget.value)}
            data-testid="paste-subtitles-textarea"
          />
          <Group justify="flex-end">
            <Button
              variant="subtle"
              color="gray"
              onClick={() => setPasteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              color="grape"
              onClick={handleApplyPastedSubtitles}
              data-testid="apply-pasted-subtitles-btn"
            >
              Load Subtitles
            </Button>
          </Group>
        </Stack>
      </Modal>
    </aside>
  );
};
