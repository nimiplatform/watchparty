import { io, type Socket } from "socket.io-client";
import type {
  ChatMessage,
  HostState,
  RoomUser,
  StringDict,
} from "../../server/types";

export interface EmbeddedServerInfo {
  readonly ok: boolean;
  readonly host: string;
  readonly port: number;
  readonly origin: string;
  readonly lanEnabled: boolean;
  readonly lanUrls: readonly string[];
  readonly roomCount: number;
}

export interface LiveSyncCallbacks {
  readonly onConnect?: () => void;
  readonly onDisconnect?: (reason: string) => void;
  readonly onError?: (message: string) => void;
  readonly onHostState?: (state: HostState) => void;
  readonly onPlay?: () => void;
  readonly onPause?: () => void;
  readonly onSeek?: (seconds: number) => void;
  readonly onPlaybackRate?: (rate: number) => void;
  readonly onLoop?: (loop: boolean) => void;
  readonly onRoster?: (roster: readonly RoomUser[]) => void;
  readonly onNameMap?: (names: StringDict) => void;
  readonly onChatInit?: (messages: readonly ChatMessage[]) => void;
  readonly onChatMessage?: (message: ChatMessage) => void;
}

const CLIENT_ID_STORAGE_KEY = "watchparty:client-uuid:v1";

export function getOrCreateClientUuid(): string {
  if (typeof window !== "undefined" && window.localStorage) {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (
      existing &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        existing,
      )
    ) {
      return existing;
    }
  }

  let uuid = "";
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    uuid = crypto.randomUUID();
  } else {
    uuid = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  try {
    window.localStorage?.setItem(CLIENT_ID_STORAGE_KEY, uuid);
  } catch {
    // Ignore storage errors in restricted environments
  }
  return uuid;
}

export async function fetchEmbeddedServerInfo(): Promise<EmbeddedServerInfo | null> {
  try {
    const response = await fetch("/api/nimi-watchparty/server-info", {
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as EmbeddedServerInfo;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function toggleEmbeddedServerLanMode(
  enabled: boolean,
): Promise<EmbeddedServerInfo | null> {
  try {
    const response = await fetch("/api/nimi-watchparty/lan-mode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as EmbeddedServerInfo;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function createWatchPartyRoom(
  serverOrigin: string,
  options: { readonly roomName?: string; readonly video?: string } = {},
): Promise<{ readonly name: string }> {
  const base = serverOrigin.replace(/\/+$/, "");
  const response = await fetch(`${base}/createRoom`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(options),
  });
  if (!response.ok) {
    throw new Error(`WatchParty server returned HTTP ${response.status}`);
  }
  const data = (await response.json()) as { name?: string };
  if (!data?.name) {
    throw new Error("WatchParty server did not return a room name.");
  }
  return { name: data.name.replace(/^\/+/, "") };
}

export class WatchPartyRoomClient {
  private readonly socket: Socket;
  public readonly serverOrigin: string;
  public readonly roomName: string;
  public readonly clientId: string;

  constructor(
    serverOrigin: string,
    roomName: string,
    displayName: string,
    callbacks: LiveSyncCallbacks,
  ) {
    this.serverOrigin = serverOrigin.replace(/\/+$/, "");
    this.roomName = roomName.replace(/^\/+/, "");
    this.clientId = getOrCreateClientUuid();

    this.socket = io(`${this.serverOrigin}/${this.roomName}`, {
      query: { clientId: this.clientId },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });

    this.socket.on("connect", () => {
      if (displayName.trim()) {
        this.socket.emit("CMD:name", displayName.trim());
      }
      callbacks.onConnect?.();
    });

    this.socket.on("disconnect", (reason) => {
      callbacks.onDisconnect?.(reason);
    });

    this.socket.on("connect_error", (err) => {
      callbacks.onError?.(err.message || "Could not connect to WatchParty room.");
    });

    this.socket.on("REC:host", (state: HostState) => {
      callbacks.onHostState?.(state);
    });
    this.socket.on("REC:play", () => {
      callbacks.onPlay?.();
    });
    this.socket.on("REC:pause", () => {
      callbacks.onPause?.();
    });
    this.socket.on("REC:seek", (seconds: number) => {
      if (typeof seconds === "number" && Number.isFinite(seconds)) {
        callbacks.onSeek?.(seconds);
      }
    });
    this.socket.on("REC:playbackRate", (rate: number) => {
      if (typeof rate === "number" && Number.isFinite(rate)) {
        callbacks.onPlaybackRate?.(rate);
      }
    });
    this.socket.on("REC:loop", (loop: boolean) => {
      if (typeof loop === "boolean") {
        callbacks.onLoop?.(loop);
      }
    });
    this.socket.on("roster", (roster: RoomUser[]) => {
      if (Array.isArray(roster)) {
        callbacks.onRoster?.(roster);
      }
    });
    this.socket.on("REC:nameMap", (names: StringDict) => {
      if (names && typeof names === "object") {
        callbacks.onNameMap?.(names);
      }
    });
    this.socket.on("chatinit", (messages: ChatMessage[]) => {
      if (Array.isArray(messages)) {
        callbacks.onChatInit?.(messages);
      }
    });
    this.socket.on("REC:chat", (message: ChatMessage) => {
      if (message && typeof message === "object") {
        callbacks.onChatMessage?.(message);
      }
    });
  }

  public setName(name: string): void {
    if (name.trim()) {
      this.socket.emit("CMD:name", name.trim());
    }
  }

  public emitHost(videoUrl: string): void {
    this.socket.emit("CMD:host", videoUrl);
  }

  public emitPlay(): void {
    this.socket.emit("CMD:play");
  }

  public emitPause(): void {
    this.socket.emit("CMD:pause");
  }

  public emitSeek(seconds: number): void {
    this.socket.emit("CMD:seek", seconds);
  }

  public emitPlaybackRate(rate: number): void {
    this.socket.emit("CMD:playbackRate", rate);
  }

  public emitLoop(loop: boolean): void {
    this.socket.emit("CMD:loop", loop);
  }

  public emitTimestamp(seconds: number): void {
    this.socket.emit("CMD:ts", seconds);
  }

  public sendChat(message: string): void {
    const trimmed = message.trim();
    if (trimmed) {
      this.socket.emit("CMD:chat", trimmed);
    }
  }

  public disconnect(): void {
    this.socket.disconnect();
  }
}
