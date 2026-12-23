/**
 * Core types faithfully matching upstream WatchParty (`howardchung/watchparty`, MIT).
 */

export interface HostState {
  video: string;
  videoTS: number;
  subtitle: string;
  playbackRate: number;
  paused: boolean;
  isVBrowserLarge: boolean;
  controller: string | undefined;
  loop: boolean;
}

export interface RoomUser {
  id: string;
  isVideoChat?: boolean;
  isScreenShare?: boolean;
  isMuted?: boolean;
}

export interface ChatMessageBase {
  id: string;
  cmd?: string;
  msg: string;
  system?: boolean;
  replyToId?: string;
  replyToTimestamp?: string;
}

export interface ChatMessage extends ChatMessageBase {
  timestamp: string;
  videoTS?: number;
  isSub?: boolean;
}

export interface PlaylistVideo {
  name: string;
  channel: string;
  duration: number;
  url: string;
  type: string;
}

export interface RoomSummary {
  roomId: string;
  roomName: string;
  rosterCount: number;
  video: string;
  paused: boolean;
  videoTS: number;
  lastUpdateTime: string;
}

export type StringDict = Record<string, string>;
export type NumberDict = Record<string, number>;
