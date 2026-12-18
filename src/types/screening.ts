export interface SubtitleCue {
  readonly id: string;
  readonly index: number;
  readonly startTime: number;
  readonly endTime: number;
  readonly text: string;
}

export type ScreeningSourceKind = "demo" | "local-file";

export type DemoReelTheme = "nocturne" | "kyoto";

export interface ScreeningItem {
  readonly id: string;
  readonly title: string;
  readonly sourceKind: ScreeningSourceKind;
  readonly demoTheme?: DemoReelTheme;
  readonly duration: number;
  readonly subtitleLabel: string;
  readonly cues: readonly SubtitleCue[];
  readonly fileName?: string;
  readonly fileSize?: number;
  readonly addedAt: string;
}

export type NoteCategory = "reaction" | "bookmark" | "bilingual" | "discussion";

export interface ReactionNote {
  readonly id: string;
  readonly timestamp: number;
  readonly category: NoteCategory;
  readonly text: string;
  readonly emoji?: string;
  readonly videoId: string;
  readonly videoTitle: string;
  readonly sourceCueText?: string;
  readonly createdAt: string;
}

export interface ScreeningRoom {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly activeItemId: string;
  readonly playlist: readonly ScreeningItem[];
  readonly notes: readonly ReactionNote[];
  readonly lastPlaybackTime: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WatchPartyStoreData {
  readonly version: 1;
  readonly activeRoomId: string;
  readonly rooms: readonly ScreeningRoom[];
}

export type AiCompanionMode = "explain" | "translate" | "recap";

export type TargetLanguage =
  | "Chinese (Simplified)"
  | "English"
  | "Japanese"
  | "Spanish"
  | "French"
  | "Korean";

export interface FilmCompanionRunResult {
  readonly status: "completed" | "connection-required" | "aborted" | "error";
  readonly text: string;
  readonly message?: string;
}
