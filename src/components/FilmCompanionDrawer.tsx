import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconBookmarkPlus,
  IconCheck,
  IconLanguage,
  IconMessageCircle,
  IconPlayerStop,
  IconShieldCheck,
  IconSparkles,
  IconX,
} from "@tabler/icons-react";
import {
  COMPANION_SLOT_ID,
  resolveContextCues,
  runFilmCompanionStream,
  subscribeNimiDisconnectAbort,
} from "../nimi/filmCompanion";
import type {
  AiCompanionMode,
  NoteCategory,
  ReactionNote,
  SubtitleCue,
  TargetLanguage,
} from "../types/screening";
import { formatTimestamp } from "../utils/subtitles";

const TARGET_LANGUAGES: TargetLanguage[] = [
  "Chinese (Simplified)",
  "English",
  "Japanese",
  "Spanish",
  "French",
  "Korean",
];

interface FilmCompanionDrawerProps {
  readonly mode: AiCompanionMode;
  readonly onModeChange: (mode: AiCompanionMode) => void;
  readonly roomName: string;
  readonly videoTitle: string;
  readonly currentTime: number;
  readonly cues: readonly SubtitleCue[];
  readonly selectedCueIds: readonly string[];
  readonly notes: readonly ReactionNote[];
  readonly onClose: () => void;
  readonly onSaveCompanionNote: (input: {
    readonly category: NoteCategory;
    readonly text: string;
    readonly emoji: string;
    readonly sourceCueText?: string;
  }) => void;
}

const RUN_LABEL_BY_MODE: Record<AiCompanionMode, string> = {
  explain: "Explain Scene (Spoiler-Free)",
  translate: "Translate Subtitles",
  recap: "Generate Club Recap",
};

const APPLY_LABEL_BY_MODE: Record<AiCompanionMode, string> = {
  explain: "Save Scene Note",
  translate: "Save Bilingual Note",
  recap: "Save Club Recap",
};

const APPLY_CATEGORY_BY_MODE: Record<AiCompanionMode, NoteCategory> = {
  explain: "bookmark",
  translate: "bilingual",
  recap: "discussion",
};

const APPLY_EMOJI_BY_MODE: Record<AiCompanionMode, string> = {
  explain: "💡",
  translate: "🌐",
  recap: "🎞️",
};

export const FilmCompanionDrawer: React.FC<FilmCompanionDrawerProps> = ({
  mode,
  onModeChange,
  roomName,
  videoTitle,
  currentTime,
  cues,
  selectedCueIds,
  notes,
  onClose,
  onSaveCompanionNote,
}) => {
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>(
    "Chinese (Simplified)",
  );
  const [userQuestion, setUserQuestion] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [outputText, setOutputText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const contextCues = useMemo(
    () => resolveContextCues(mode, cues, currentTime, selectedCueIds),
    [mode, cues, currentTime, selectedCueIds],
  );

  // App Shell 0.28.0 passive lifecycle observer:
  // - Transient disconnect aborts in-flight AI stream while keeping local rooms & draft intact.
  // - Revocation (`snapshot.revoked`), sign-out, or account switch (`viewKey` changed)
  //   clears ephemeral AI output while NEVER deleting local rooms, notes, or live WatchParty sync.
  useEffect(() => {
    const unsubscribe = subscribeNimiDisconnectAbort(
      () => {
        if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) {
          abortControllerRef.current.abort();
        }
      },
      {
        onAccountCleared: () => {
          setOutputText("");
          setErrorMessage(null);
          setSavedToast(false);
          setStreaming(false);
        },
      },
    );
    return () => {
      unsubscribe();
      if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleStop = () => {
    if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) {
      abortControllerRef.current.abort();
    }
    setStreaming(false);
  };

  const handleRun = async () => {
    if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setErrorMessage(null);
    setSavedToast(false);
    setOutputText("");
    setStreaming(true);

    const result = await runFilmCompanionStream({
      mode,
      roomName,
      videoTitle,
      currentTime,
      cues,
      selectedCueIds,
      notes,
      targetLanguage,
      userQuestion,
      signal: controller.signal,
      onDelta: (_delta, fullText) => {
        setOutputText(fullText);
      },
    });

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
    }
    setStreaming(false);

    if (result.status === "connection-required") {
      // Nimi Center slides open with contextual guidance; show no redundant App error toast.
      return;
    }

    if (result.status === "error") {
      setErrorMessage(result.message ?? "AI Film Companion request failed.");
      return;
    }

    if (result.text) {
      setOutputText(result.text);
    }
  };

  const handleApplyToNotes = () => {
    const trimmed = outputText.trim();
    if (!trimmed) return;
    const leadCueText = contextCues[contextCues.length - 1]?.text;
    onSaveCompanionNote({
      category: APPLY_CATEGORY_BY_MODE[mode],
      text: trimmed,
      emoji: APPLY_EMOJI_BY_MODE[mode],
      sourceCueText: leadCueText,
    });
    setSavedToast(true);
  };

  return (
    <aside
      className="wp-ai-drawer"
      aria-label="AI Film Companion"
      data-testid="nimi-watchparty-ai-panel"
    >
      <Group
        justify="space-between"
        px="md"
        py="sm"
        style={{
          borderBottom: "1px solid var(--wp-border)",
          background: "rgba(15, 17, 23, 0.9)",
        }}
      >
        <Group gap="xs" wrap="nowrap">
          <IconSparkles size={17} color="#20c997" />
          <Text fw={700} size="sm">
            AI Film Companion
          </Text>
        </Group>

        <Group gap="xs" wrap="nowrap">
          <nimi-model-pill slot-id={COMPANION_SLOT_ID}></nimi-model-pill>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            onClick={onClose}
            data-testid="nimi-watchparty-ai-close"
            aria-label="Close AI Film Companion"
          >
            <IconX size={16} />
          </ActionIcon>
        </Group>
      </Group>

      <Stack
        gap="sm"
        p="md"
        style={{ flex: 1, minHeight: 0, overflow: "hidden" }}
      >
        <SegmentedControl
          fullWidth
          size="xs"
          value={mode}
          onChange={(val) => {
            setSavedToast(false);
            setErrorMessage(null);
            onModeChange(val as AiCompanionMode);
          }}
          data={[
            {
              value: "explain",
              label: (
                <Group gap={4} justify="center" wrap="nowrap" data-testid="ai-mode-explain">
                  <IconShieldCheck size={13} />
                  <span>Explain</span>
                </Group>
              ),
            },
            {
              value: "translate",
              label: (
                <Group gap={4} justify="center" wrap="nowrap" data-testid="ai-mode-translate">
                  <IconLanguage size={13} />
                  <span>Translate</span>
                </Group>
              ),
            },
            {
              value: "recap",
              label: (
                <Group gap={4} justify="center" wrap="nowrap" data-testid="ai-mode-recap">
                  <IconMessageCircle size={13} />
                  <span>Club Recap</span>
                </Group>
              ),
            },
          ]}
        />

        {/* Context Grounding Strip */}
        <div
          style={{
            padding: "8px 10px",
            borderRadius: "8px",
            background: "rgba(255, 255, 255, 0.03)",
            border: "1px solid var(--wp-border)",
          }}
        >
          <Group justify="space-between" gap="xs" mb={4}>
            <Badge size="xs" color="teal" variant="light">
              {mode === "explain"
                ? `Spoiler-Free <= ${formatTimestamp(currentTime)}`
                : mode === "translate"
                  ? selectedCueIds.length > 0
                    ? `${selectedCueIds.length} Selected Cue(s)`
                    : `Active Window @ ${formatTimestamp(currentTime)}`
                  : `${notes.length} Room Note(s) · <= ${formatTimestamp(currentTime)}`}
            </Badge>
            <Text size="11px" c="dimmed">
              {contextCues.length} subtitle cue(s) in context
            </Text>
          </Group>
          <Text size="11px" c="dimmed" lineClamp={2}>
            {contextCues.length > 0
              ? contextCues[contextCues.length - 1].text
              : "Import an .srt/.vtt script or advance playback to ground answers on dialogue."}
          </Text>
        </div>

        {mode === "translate" && (
          <Select
            size="xs"
            label="Target language"
            value={targetLanguage}
            onChange={(val) => {
              if (val) setTargetLanguage(val as TargetLanguage);
            }}
            data={TARGET_LANGUAGES}
            data-testid="ai-target-language-select"
          />
        )}

        <TextInput
          size="xs"
          placeholder={
            mode === "explain"
              ? "Optional: ask about an idiom, prop, or cultural reference..."
              : mode === "translate"
                ? "Optional: tone hint (e.g. literary, casual, film noir)..."
                : "Optional: focus topic for Film Club discussion..."
          }
          value={userQuestion}
          onChange={(e) => setUserQuestion(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !streaming) {
              void handleRun();
            }
          }}
          data-testid="ai-question-input"
        />

        <Group gap="xs">
          <Button
            size="xs"
            color="teal"
            style={{ flex: 1 }}
            loading={streaming}
            leftSection={<IconSparkles size={14} />}
            onClick={() => void handleRun()}
            data-testid="nimi-watchparty-run-btn"
          >
            {RUN_LABEL_BY_MODE[mode]}
          </Button>
          {streaming && (
            <Button
              size="xs"
              variant="light"
              color="red"
              leftSection={<IconPlayerStop size={14} />}
              onClick={handleStop}
              data-testid="nimi-watchparty-stop-btn"
            >
              Stop
            </Button>
          )}
        </Group>

        {errorMessage && (
          <Alert color="red" variant="light" py="xs">
            <Text size="xs">{errorMessage}</Text>
          </Alert>
        )}

        <div className="wp-ai-output" data-testid="nimi-watchparty-output">
          {outputText ? (
            outputText
          ) : (
            <Text size="xs" c="dimmed">
              {mode === "explain"
                ? "Click Explain Scene (Spoiler-Free) to unpack idioms, cinema references, and subtext from the current timestamp window without spoiling upcoming scenes."
                : mode === "translate"
                  ? "Select subtitle lines in the transcript sidebar (or use the active scene window) and click Translate Subtitles to generate a bilingual study card."
                  : "Click Generate Club Recap to synthesize your watched scenes and timestamped room notes into discussion prompts."}
            </Text>
          )}
        </div>

        <Group justify="space-between" align="center">
          {savedToast ? (
            <Group gap={4}>
              <IconCheck size={14} color="#21ba45" />
              <Text size="xs" c="green.4" data-testid="ai-saved-toast">
                Saved to Notes @ {formatTimestamp(currentTime)}
              </Text>
            </Group>
          ) : (
            <Text size="11px" c="dimmed">
              Notes stay locally in this screening room.
            </Text>
          )}

          <Button
            size="xs"
            variant="filled"
            color="blue"
            disabled={streaming || !outputText.trim()}
            leftSection={<IconBookmarkPlus size={14} />}
            onClick={handleApplyToNotes}
            data-testid="nimi-watchparty-apply-btn"
          >
            {APPLY_LABEL_BY_MODE[mode]}
          </Button>
        </Group>
      </Stack>
    </aside>
  );
};
