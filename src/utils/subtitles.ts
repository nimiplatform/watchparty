import type { SubtitleCue } from "../types/screening";

/**
 * Formats seconds into cinema timecode (`MM:SS` or `H:MM:SS`).
 */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "00:00";
  }
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Parses an SRT or WebVTT timestamp (`HH:MM:SS,mmm`, `HH:MM:SS.mmm`, or `MM:SS.mmm`)
 * into seconds. Returns `null` if invalid.
 */
export function parseSubtitleTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);
  const millisRaw = match[4] ?? "0";
  const millis = Number.parseInt(millisRaw.padEnd(3, "0"), 10);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    !Number.isFinite(millis) ||
    minutes >= 60 ||
    seconds >= 60
  ) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

function stripSubtitleMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]+\}/g, "")
    .trim();
}

/**
 * Parses `.srt` or `.vtt` subtitle text into normalized, chronologically sorted cues.
 */
export function parseSubtitles(rawInput: string): SubtitleCue[] {
  const normalized = rawInput
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!normalized) {
    return [];
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0);

    if (lines.length === 0) {
      continue;
    }

    const firstLine = lines[0].trim();
    if (
      firstLine.startsWith("WEBVTT") ||
      firstLine.startsWith("NOTE") ||
      firstLine.startsWith("STYLE") ||
      firstLine.startsWith("REGION")
    ) {
      continue;
    }

    const timeLineIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeLineIndex === -1) {
      continue;
    }

    const timeLine = lines[timeLineIndex];
    const [rawStart, rawEndWithSettings] = timeLine.split("-->");
    if (!rawStart || !rawEndWithSettings) {
      continue;
    }

    const rawEnd = rawEndWithSettings.trim().split(/\s+/)[0] ?? "";
    const startTime = parseSubtitleTimestamp(rawStart);
    const endTime = parseSubtitleTimestamp(rawEnd);
    if (startTime === null || endTime === null) {
      continue;
    }

    const textLines = lines
      .slice(timeLineIndex + 1)
      .map(stripSubtitleMarkup)
      .filter((line) => line.length > 0);

    if (textLines.length === 0) {
      continue;
    }

    const safeEnd = endTime > startTime ? endTime : startTime + 2;
    const cueIndex = cues.length + 1;
    cues.push({
      id: `cue-${cueIndex}-${Math.round(startTime * 1000)}`,
      index: cueIndex,
      startTime,
      endTime: safeEnd,
      text: textLines.join("\n"),
    });
  }

  cues.sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
  return cues.map((cue, idx) => ({
    ...cue,
    index: idx + 1,
  }));
}

/**
 * Finds the active subtitle cue at a given playback timestamp.
 */
export function findActiveCue(
  cues: readonly SubtitleCue[],
  currentTime: number,
): SubtitleCue | null {
  for (const cue of cues) {
    if (currentTime >= cue.startTime && currentTime <= cue.endTime) {
      return cue;
    }
  }
  return null;
}

/**
 * Returns subtitle cues strictly up to `currentTime + graceSeconds` so spoiler-free
 * explanations NEVER leak upcoming plot or dialogue lines.
 */
export function getSpoilerFreeSubtitleWindow(
  cues: readonly SubtitleCue[],
  currentTime: number,
  options?: {
    readonly lookbackSeconds?: number;
    readonly graceSeconds?: number;
    readonly maxCues?: number;
  },
): SubtitleCue[] {
  const lookbackSeconds = options?.lookbackSeconds ?? 45;
  const graceSeconds = options?.graceSeconds ?? 2;
  const maxCues = options?.maxCues ?? 10;
  const upperBound = Math.max(0, currentTime) + graceSeconds;
  const lowerBound = Math.max(0, currentTime - lookbackSeconds);

  const nonSpoiler = cues.filter((cue) => cue.startTime <= upperBound);
  if (nonSpoiler.length === 0) {
    return [];
  }

  const inWindow = nonSpoiler.filter((cue) => cue.endTime >= lowerBound);
  const selected = inWindow.length > 0 ? inWindow : nonSpoiler.slice(-maxCues);
  return selected.slice(-maxCues);
}

/**
 * Formats cues into timestamped transcript lines for AI prompt grounding or display.
 */
export function formatCuesForPrompt(cues: readonly SubtitleCue[]): string {
  return cues
    .map(
      (cue) =>
        `[${formatTimestamp(cue.startTime)} - ${formatTimestamp(cue.endTime)}] ${cue.text.replace(/\n+/g, " / ")}`,
    )
    .join("\n");
}

function formatVttTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

/**
 * Serializes parsed cues back into a standards-compliant WebVTT string.
 */
export function serializeCuesToVtt(cues: readonly SubtitleCue[]): string {
  const body = cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatVttTime(cue.startTime)} --> ${formatVttTime(cue.endTime)}\n${cue.text}`,
    )
    .join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}
