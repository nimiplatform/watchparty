import React, { useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Menu,
  Slider,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconBadgeCc,
  IconBookmarkPlus,
  IconCheck,
  IconLanguage,
  IconMaximize,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerSkipForwardFilled,
  IconRepeat,
  IconRewindBackward5,
  IconRewindForward5,
  IconSparkles,
  IconTheater,
  IconVideo,
  IconVolume,
  IconVolumeOff,
} from "@tabler/icons-react";
import type {
  AiCompanionMode,
  ReactionNote,
  ScreeningItem,
  SubtitleCue,
} from "../types/screening";
import { formatTimestamp } from "../utils/subtitles";
import { CinemaCanvas } from "./CinemaCanvas";

const QUICK_REACTIONS = [
  { emoji: "🎬", label: "Great cinematography / framing" },
  { emoji: "💡", label: "Key plot detail or clue" },
  { emoji: "🔥", label: "Standout dialogue or performance" },
  { emoji: "❤️", label: "Favorite moment" },
  { emoji: "❓", label: "Question for Film Club discussion" },
] as const;

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

interface TheaterStageProps {
  readonly activeItem: ScreeningItem;
  readonly localVideoUrl: string | null;
  readonly videoRef: React.RefObject<HTMLVideoElement>;
  readonly currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly playbackRate: number;
  readonly loop: boolean;
  readonly muted: boolean;
  readonly volume: number;
  readonly showSubtitles: boolean;
  readonly theaterMode: boolean;
  readonly activeCue: SubtitleCue | null;
  readonly notesForVideo: readonly ReactionNote[];
  readonly hasNextInQueue: boolean;
  readonly onTogglePlay: () => void;
  readonly onSeek: (seconds: number) => void;
  readonly onSetPlaybackRate: (rate: number) => void;
  readonly onToggleLoop: () => void;
  readonly onToggleSubtitles: () => void;
  readonly onToggleMute: () => void;
  readonly onSetVolume: (volume: number) => void;
  readonly onToggleTheaterMode: () => void;
  readonly onPlayNext: () => void;
  readonly onQuickReaction: (emoji: string, label: string) => void;
  readonly onBookmarkMoment: () => void;
  readonly onOpenAiWithMode: (mode: AiCompanionMode) => void;
  readonly onDropFiles: (files: FileList) => void;
  readonly onOpenVideoPicker: () => void;
  readonly onVideoTimeUpdate: (seconds: number) => void;
  readonly onVideoLoadedMetadata: (durationSeconds: number) => void;
  readonly onVideoEnded: () => void;
  readonly onVideoPlayStateChange: (paused: boolean) => void;
}

export const TheaterStage: React.FC<TheaterStageProps> = ({
  activeItem,
  localVideoUrl,
  videoRef,
  currentTime,
  duration,
  paused,
  playbackRate,
  loop,
  muted,
  volume,
  showSubtitles,
  theaterMode,
  activeCue,
  notesForVideo,
  hasNextInQueue,
  onTogglePlay,
  onSeek,
  onSetPlaybackRate,
  onToggleLoop,
  onToggleSubtitles,
  onToggleMute,
  onSetVolume,
  onToggleTheaterMode,
  onPlayNext,
  onQuickReaction,
  onBookmarkMoment,
  onOpenAiWithMode,
  onDropFiles,
  onOpenVideoPicker,
  onVideoTimeUpdate,
  onVideoLoadedMetadata,
  onVideoEnded,
  onVideoPlayStateChange,
}) => {
  const screenRef = useRef<HTMLDivElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState(0);

  const effectiveDuration = duration > 0 ? duration : activeItem.duration || 1;
  const progressPercent = Math.min(
    100,
    Math.max(0, (currentTime / effectiveDuration) * 100),
  );

  const bookmarkPips = useMemo(() => {
    if (effectiveDuration <= 0) return [];
    return notesForVideo.slice(0, 30).map((note) => ({
      id: note.id,
      pct: Math.min(100, Math.max(0, (note.timestamp / effectiveDuration) * 100)),
    }));
  }, [notesForVideo, effectiveDuration]);

  const handleScrubClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    onSeek(pct * effectiveDuration);
  };

  const handleScrubMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    setHoverPercent(pct * 100);
    setHoverTime(pct * effectiveDuration);
  };

  const handleFullscreen = () => {
    const target = screenRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void target.requestFullscreen?.();
    }
  };

  const needsLocalReattach =
    activeItem.sourceKind === "local-file" && !localVideoUrl;

  return (
    <section className="wp-theater-column" aria-label="Screening theater">
      <div
        ref={screenRef}
        className={`wp-screen-wrapper ${dragActive ? "wp-drop-active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onDropFiles(e.dataTransfer.files);
          }
        }}
      >
        {activeItem.sourceKind === "demo" ? (
          <CinemaCanvas
            theme={activeItem.demoTheme ?? "nocturne"}
            title={activeItem.title}
            currentTime={currentTime}
            duration={effectiveDuration}
            paused={paused}
            onTogglePlay={onTogglePlay}
          />
        ) : needsLocalReattach ? (
          <div
            style={{
              textAlign: "center",
              padding: "28px",
              maxWidth: "460px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <IconVideo size={44} color="#2185d0" />
            <Text fw={700} size="lg">
              {activeItem.title}
            </Text>
            <Text size="sm" c="dimmed">
              Re-select your local video file ({activeItem.fileName ?? "video"})
              to resume playback. Your imported subtitles ({activeItem.cues.length}{" "}
              cues) and timestamped notes are already loaded.
            </Text>
            <Button
              leftSection={<IconVideo size={16} />}
              onClick={onOpenVideoPicker}
            >
              Re-attach Local Video
            </Button>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={localVideoUrl ?? undefined}
            className="wp-video-element"
            playsInline
            loop={loop}
            muted={muted}
            onClick={onTogglePlay}
            onTimeUpdate={(e) => onVideoTimeUpdate(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) =>
              onVideoLoadedMetadata(e.currentTarget.duration)
            }
            onPlay={() => onVideoPlayStateChange(false)}
            onPause={() => onVideoPlayStateChange(true)}
            onEnded={onVideoEnded}
            data-testid="local-video-player"
          />
        )}

        {showSubtitles && activeCue && (
          <div
            className="wp-subtitle-overlay"
            data-testid="cinema-subtitle-overlay"
            title="Click to inspect this line in AI Film Companion"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAiWithMode("explain");
            }}
          >
            {activeCue.text}
          </div>
        )}
      </div>

      {/* Transport Controls Bar */}
      <div className="wp-controls-bar">
        <div
          className="wp-scrubber-track"
          role="slider"
          aria-label="Playback timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          data-testid="playback-scrubber"
          onClick={handleScrubClick}
          onMouseMove={handleScrubMove}
          onMouseLeave={() => setHoverTime(null)}
        >
          <div
            className="wp-scrubber-fill"
            style={{ width: `${progressPercent}%` }}
          />
          {bookmarkPips.map((pip) => (
            <span
              key={pip.id}
              className="wp-bookmark-pip"
              style={{ left: `${pip.pct}%` }}
            />
          ))}
          {hoverTime !== null && (
            <Badge
              size="xs"
              color="dark"
              style={{
                position: "absolute",
                bottom: "16px",
                left: `${hoverPercent}%`,
                transform: "translateX(-50%)",
                pointerEvents: "none",
              }}
            >
              {formatTimestamp(hoverTime)}
            </Badge>
          )}
        </div>

        <Group justify="space-between" wrap="wrap" gap="xs">
          <Group gap={6} wrap="nowrap">
            <Tooltip label={paused ? "Play (Space)" : "Pause (Space)"}>
              <ActionIcon
                variant="filled"
                color="blue"
                size="md"
                onClick={onTogglePlay}
                data-testid="play-pause-btn"
                aria-label={paused ? "Play" : "Pause"}
              >
                {paused ? (
                  <IconPlayerPlayFilled size={16} />
                ) : (
                  <IconPlayerPauseFilled size={16} />
                )}
              </ActionIcon>
            </Tooltip>

            <Tooltip label="Back 5 seconds">
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => onSeek(Math.max(0, currentTime - 5))}
                aria-label="Seek back 5 seconds"
              >
                <IconRewindBackward5 size={17} />
              </ActionIcon>
            </Tooltip>

            <Tooltip label="Forward 5 seconds">
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() =>
                  onSeek(Math.min(effectiveDuration, currentTime + 5))
                }
                aria-label="Seek forward 5 seconds"
              >
                <IconRewindForward5 size={17} />
              </ActionIcon>
            </Tooltip>

            {hasNextInQueue && (
              <Tooltip label="Next in queue">
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  onClick={onPlayNext}
                  aria-label="Next in queue"
                >
                  <IconPlayerSkipForwardFilled size={16} />
                </ActionIcon>
              </Tooltip>
            )}

            <Text
              size="xs"
              fw={700}
              ff="monospace"
              data-testid="current-timecode"
              ml={4}
            >
              {formatTimestamp(currentTime)} / {formatTimestamp(effectiveDuration)}
            </Text>
          </Group>

          <Group gap={6} wrap="nowrap">
            <Menu shadow="md" width={110}>
              <Menu.Target>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="gray"
                  aria-label="Playback speed"
                >
                  {playbackRate}x
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {PLAYBACK_RATES.map((rate) => (
                  <Menu.Item
                    key={rate}
                    onClick={() => onSetPlaybackRate(rate)}
                    rightSection={
                      playbackRate === rate ? <IconCheck size={14} /> : null
                    }
                  >
                    {rate}x
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>

            <Tooltip label={loop ? "Loop: On" : "Loop: Off"}>
              <ActionIcon
                variant={loop ? "light" : "subtle"}
                color={loop ? "green" : "gray"}
                onClick={onToggleLoop}
                aria-label="Toggle loop"
              >
                <IconRepeat size={16} />
              </ActionIcon>
            </Tooltip>

            <Tooltip
              label={
                showSubtitles ? "Cinema Subtitles: On (C)" : "Cinema Subtitles: Off (C)"
              }
            >
              <ActionIcon
                variant={showSubtitles ? "light" : "subtle"}
                color={showSubtitles ? "green" : "gray"}
                onClick={onToggleSubtitles}
                data-testid="toggle-subtitles-btn"
                aria-label="Toggle subtitles"
              >
                <IconBadgeCc size={17} />
              </ActionIcon>
            </Tooltip>

            <Tooltip label="Bookmark current moment (B)">
              <Button
                size="compact-xs"
                variant="light"
                color="yellow"
                leftSection={<IconBookmarkPlus size={14} />}
                onClick={onBookmarkMoment}
                data-testid="bookmark-moment-btn"
              >
                Bookmark
              </Button>
            </Tooltip>

            {activeItem.sourceKind === "local-file" && (
              <Group gap={6} wrap="nowrap" ml={4}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  onClick={onToggleMute}
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
                </ActionIcon>
                <div style={{ width: 68 }}>
                  <Slider
                    size="xs"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={onSetVolume}
                    aria-label="Volume"
                  />
                </div>
              </Group>
            )}

            <Tooltip label={theaterMode ? "Show sidebar" : "Theater mode"}>
              <ActionIcon
                variant={theaterMode ? "light" : "subtle"}
                color={theaterMode ? "blue" : "gray"}
                onClick={onToggleTheaterMode}
                aria-label="Toggle theater mode"
              >
                <IconTheater size={17} />
              </ActionIcon>
            </Tooltip>

            <Tooltip label="Fullscreen">
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={handleFullscreen}
                aria-label="Fullscreen"
              >
                <IconMaximize size={16} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </div>

      {/* Film Club Reaction & Context Strip */}
      <Group
        justify="space-between"
        gap="xs"
        px={4}
        wrap="wrap"
      >
        <Group gap="xs" wrap="wrap">
          <Text size="sm" fw={600} lineClamp={1} data-testid="active-video-title">
            {activeItem.title}
          </Text>
          <Badge size="xs" variant="outline" color="gray">
            {activeItem.cues.length} subtitle cues
          </Badge>
        </Group>

        <Group gap={6} wrap="wrap">
          {QUICK_REACTIONS.map((item) => (
            <Tooltip key={item.emoji} label={`Stamp ${item.emoji}: ${item.label}`}>
              <ActionIcon
                size="sm"
                variant="light"
                color="gray"
                onClick={() => onQuickReaction(item.emoji, item.label)}
                aria-label={`Quick reaction ${item.label}`}
              >
                <span style={{ fontSize: 13 }}>{item.emoji}</span>
              </ActionIcon>
            </Tooltip>
          ))}

          <Button
            size="compact-xs"
            variant="subtle"
            color="teal"
            leftSection={<IconSparkles size={13} />}
            onClick={() => onOpenAiWithMode("explain")}
          >
            Explain Scene
          </Button>
          <Button
            size="compact-xs"
            variant="subtle"
            color="cyan"
            leftSection={<IconLanguage size={13} />}
            onClick={() => onOpenAiWithMode("translate")}
          >
            Translate Line
          </Button>
        </Group>
      </Group>
    </section>
  );
};
