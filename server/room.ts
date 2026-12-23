/**
 * Genuine upstream zero-DB WatchParty Socket.IO Room implementation, faithfully
 * restored from `howardchung/watchparty` (`server/room.ts`, MIT) without optional
 * Postgres/Redis/Firebase/Stripe/Docker cloud SaaS dependencies.
 */

import type { Server, Socket } from "socket.io";
import type {
  ChatMessage,
  ChatMessageBase,
  HostState,
  NumberDict,
  PlaylistVideo,
  RoomSummary,
  RoomUser,
  StringDict,
} from "./types.js";

declare module "socket.io" {
  interface Socket {
    clientId: string;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUUID(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export class Room {
  // Synchronized room state
  public video = "";
  public videoTS = 0;
  public subtitle = "";
  public playbackRate = 1;
  public paused = false;
  public loop = false;
  public playlist: PlaylistVideo[] = [];

  private chat: ChatMessage[] = [];
  private nameMap: StringDict = {};
  private pictureMap: StringDict = {};
  private tsMap: NumberDict = {};
  private lastTsMap = Date.now();
  private socketIdMap: StringDict = {};
  private tsInterval: ReturnType<typeof setInterval> | undefined;
  private preventTSUpdate = false;
  private preventTSTimer: ReturnType<typeof setTimeout> | undefined;

  public readonly roomId: string; // e.g. "/curious-otter-runs"
  public roster: RoomUser[] = [];
  public lastUpdateTime: Date = new Date();
  private readonly io: Server;

  constructor(io: Server, roomId: string) {
    this.io = io;
    this.roomId = roomId.startsWith("/") ? roomId : `/${roomId}`;

    this.tsInterval = setInterval(() => {
      const memberIds = new Set(this.roster.map((p) => p.id));
      for (const key of Object.keys(this.tsMap)) {
        if (!memberIds.has(key)) {
          delete this.tsMap[key];
        }
      }
      if (this.video) {
        this.lastTsMap = Date.now();
        this.io.of(this.roomId).emit("REC:tsMap", this.tsMap);
      }
    }, 1000);
    if (typeof this.tsInterval.unref === "function") {
      this.tsInterval.unref();
    }

    const nsp = this.io.of(this.roomId);
    nsp.use((socket, next) => {
      const clientId = socket.handshake.query?.clientId;
      if (!isValidUUID(clientId)) {
        next(new Error("Invalid clientId format"));
        return;
      }

      // Disconnect any duplicate socket claiming the same clientId
      const existingSocketId = this.socketIdMap[clientId];
      if (existingSocketId && existingSocketId !== socket.id) {
        nsp.sockets.get(existingSocketId)?.disconnect(true);
      }

      this.socketIdMap[clientId] = socket.id;
      if (!this.roster.some((user) => user.id === clientId)) {
        this.roster.push({ id: clientId });
      }
      next();
    });

    nsp.on("connection", (socket: Socket) => {
      const clientId = socket.handshake.query?.clientId;
      if (!isValidUUID(clientId)) {
        socket.disconnect(true);
        return;
      }
      socket.clientId = clientId;
      this.lastUpdateTime = new Date();

      // Send complete initial state snapshot to newly joined peer
      socket.emit("REC:host", this.getHostState());
      socket.emit("REC:nameMap", this.nameMap);
      socket.emit("REC:pictureMap", this.pictureMap);
      socket.emit("REC:tsMap", this.tsMap);
      socket.emit("REC:lock", undefined);
      socket.emit("chatinit", this.chat);
      socket.emit("playlist", this.playlist);
      nsp.emit("roster", this.getRosterForApp());

      const on = (event: string, handler: (...args: unknown[]) => unknown) => {
        socket.on(event, async (...args: unknown[]) => {
          try {
            await handler(...args);
          } catch (error) {
            console.warn("[watchparty:%s] handler %s failed:", this.roomId, event, error);
          }
        });
      };

      on("CMD:name", (data) => this.changeUserName(socket, String(data ?? "")));
      on("CMD:picture", (data) => this.changeUserPicture(socket, String(data ?? "")));
      on("CMD:host", (data) => this.cmdHost(socket, String(data ?? "")));
      on("CMD:play", () => this.playVideo(socket));
      on("CMD:pause", () => this.pauseVideo(socket));
      on("CMD:seek", (data) => this.seekVideo(socket, data));
      on("CMD:playbackRate", (data) => this.setPlaybackRate(socket, data));
      on("CMD:loop", (data) => this.setLoop(data));
      on("CMD:ts", (data) => this.setTimestamp(socket, data));
      on("CMD:chat", (data) => this.sendChatMessage(socket, String(data ?? "")));
      on("CMD:chatV2", (data) => this.sendChatMessage(socket, data));
      on("CMD:subtitle", (data) => this.addSubtitles(String(data ?? "")));
      on("CMD:askHost", () => {
        socket.emit("REC:host", this.getHostState());
      });
      on("CMD:playlistAdd", (data) => this.playlistAdd(socket, String(data ?? "")));
      on("CMD:playlistNext", (data) => this.playlistNext(data));
      on("CMD:playlistMove", (data) => this.playlistMove(data));
      on("CMD:playlistDelete", (data) => this.playlistDelete(data));
      on("disconnect", () => this.onDisconnect(socket));
    });
  }

  public getSummary(): RoomSummary {
    return {
      roomId: this.roomId,
      roomName: this.roomId.replace(/^\//, ""),
      rosterCount: this.roster.length,
      video: this.video,
      paused: this.paused,
      videoTS: this.videoTS,
      lastUpdateTime: this.lastUpdateTime.toISOString(),
    };
  }

  public getHostState(): HostState {
    return {
      video: this.video,
      videoTS: this.videoTS,
      subtitle: this.subtitle,
      playbackRate: this.playbackRate,
      paused: this.paused,
      isVBrowserLarge: false,
      controller: undefined,
      loop: this.loop,
    };
  }

  public getRosterForApp(): RoomUser[] {
    return this.roster.map((user) => ({ ...user }));
  }

  public getChatHistory(): readonly ChatMessage[] {
    return this.chat;
  }

  public addChatMessage(socket: Socket | null, chatMsg: ChatMessageBase): void {
    const chatWithTime: ChatMessage = {
      ...chatMsg,
      timestamp: new Date().toISOString(),
      videoTS: socket?.clientId ? this.tsMap[socket.clientId] : undefined,
    };
    this.chat.push(chatWithTime);
    if (this.chat.length > 100) {
      this.chat = this.chat.slice(-100);
    }
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("REC:chat", chatWithTime);
  }

  private changeUserName(socket: Socket, rawName: string): void {
    const name = rawName.trim();
    if (!name || name.length > 50) return;
    this.nameMap[socket.clientId] = name;
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("REC:nameMap", this.nameMap);
  }

  private changeUserPicture(socket: Socket, rawPic: string): void {
    if (rawPic.length > 10_000) return;
    this.pictureMap[socket.clientId] = rawPic;
    this.io.of(this.roomId).emit("REC:pictureMap", this.pictureMap);
  }

  private cmdHost(socket: Socket | null, data: string): void {
    if (data.length > 50_000) return;
    this.video = data;
    this.videoTS = 0;
    this.paused = false;
    this.subtitle = "";
    this.loop = false;
    this.playbackRate = 1;
    this.tsMap = {};
    this.lastUpdateTime = new Date();
    this.preventTSUpdate = true;
    if (this.preventTSTimer) clearTimeout(this.preventTSTimer);
    this.preventTSTimer = setTimeout(() => {
      this.preventTSUpdate = false;
    }, 1000);
    if (typeof this.preventTSTimer.unref === "function") {
      this.preventTSTimer.unref();
    }

    const nsp = this.io.of(this.roomId);
    nsp.emit("REC:tsMap", this.tsMap);
    nsp.emit("REC:host", this.getHostState());
    if (socket && data) {
      this.addChatMessage(socket, { id: socket.clientId, cmd: "host", msg: data });
    }
    if (data === "") {
      this.playlistNext(null);
    }
    nsp.emit("roster", this.getRosterForApp());
  }

  private playVideo(socket: Socket): void {
    this.paused = false;
    this.lastUpdateTime = new Date();
    socket.broadcast.emit("REC:play", this.video);
    this.addChatMessage(socket, {
      id: socket.clientId,
      cmd: "play",
      msg: this.tsMap[socket.clientId]?.toString() ?? this.videoTS.toString(),
    });
  }

  private pauseVideo(socket: Socket): void {
    this.paused = true;
    this.lastUpdateTime = new Date();
    socket.broadcast.emit("REC:pause");
    this.addChatMessage(socket, {
      id: socket.clientId,
      cmd: "pause",
      msg: this.tsMap[socket.clientId]?.toString() ?? this.videoTS.toString(),
    });
  }

  private seekVideo(socket: Socket, data: unknown): void {
    if (typeof data !== "number" || !Number.isFinite(data)) return;
    this.videoTS = Math.max(0, data);
    this.lastUpdateTime = new Date();
    socket.broadcast.emit("REC:seek", this.videoTS);
    this.addChatMessage(socket, {
      id: socket.clientId,
      cmd: "seek",
      msg: this.videoTS.toString(),
    });
  }

  private setPlaybackRate(socket: Socket, data: unknown): void {
    if (typeof data !== "number" || !Number.isFinite(data) || data < 0.0625 || data > 16) {
      return;
    }
    this.playbackRate = data;
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("REC:playbackRate", data);
    this.addChatMessage(socket, {
      id: socket.clientId,
      cmd: "playbackRate",
      msg: data.toString(),
    });
  }

  private setLoop(data: unknown): void {
    if (typeof data !== "boolean") return;
    this.loop = data;
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("REC:loop", data);
  }

  private setTimestamp(socket: Socket, data: unknown): void {
    if (typeof data !== "number" || !Number.isFinite(data) || this.preventTSUpdate) {
      return;
    }
    if (data < 0 || data > this.videoTS) {
      this.videoTS = data;
    }
    const timeSinceTsMap = Date.now() - this.lastTsMap;
    this.tsMap[socket.clientId] = data - timeSinceTsMap / 1000 + 1;
  }

  private addSubtitles(data: string): void {
    if (data.length > 500_000) return;
    this.subtitle = data;
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("REC:subtitle", data);
  }

  private sendChatMessage(socket: Socket, raw: unknown): void {
    const payload = typeof raw === "string" ? { msg: raw } : raw;
    if (!payload || typeof payload !== "object") return;
    const data = payload as Record<string, unknown>;
    const msg = typeof data.msg === "string" ? data.msg : "";
    if (!msg || msg.length > 10_000) return;

    const replyToId = typeof data.replyToId === "string" ? data.replyToId : undefined;
    const replyToTimestamp =
      typeof data.replyToTimestamp === "string" ? data.replyToTimestamp : undefined;
    if (Boolean(replyToId) !== Boolean(replyToTimestamp)) return;

    this.addChatMessage(socket, {
      id: socket.clientId,
      msg,
      ...(replyToId && replyToTimestamp ? { replyToId, replyToTimestamp } : {}),
    });
  }

  public playlistAdd(socket: Socket | null, data: string): void {
    if (!data || data.length > 20_000) return;
    const item: PlaylistVideo = {
      name: data,
      channel: "Video URL",
      duration: 0,
      url: data,
      type: data.startsWith("magnet:") ? "magnet" : "file",
    };
    this.playlist.push(item);
    this.lastUpdateTime = new Date();
    this.io.of(this.roomId).emit("playlist", this.playlist);
    if (socket?.clientId) {
      this.addChatMessage(socket, {
        id: socket.clientId,
        cmd: "playlistAdd",
        msg: data,
      });
    }
    if (!this.video) {
      this.playlistNext(null);
    }
  }

  private playlistNext(raw: unknown): void {
    const data = raw ? String(raw) : null;
    if (data && this.preventTSUpdate) return;
    if (data && this.video && data !== this.video) return;
    const next = this.playlist.shift();
    this.io.of(this.roomId).emit("playlist", this.playlist);
    if (next) {
      this.cmdHost(null, next.url);
    }
  }

  private playlistDelete(index: unknown): void {
    if (
      typeof index !== "number" ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.playlist.length
    ) {
      return;
    }
    this.playlist.splice(index, 1);
    this.io.of(this.roomId).emit("playlist", this.playlist);
  }

  private playlistMove(raw: unknown): void {
    if (!raw || typeof raw !== "object") return;
    const { index, toIndex } = raw as { index?: unknown; toIndex?: unknown };
    if (
      typeof index !== "number" ||
      typeof toIndex !== "number" ||
      !Number.isInteger(index) ||
      !Number.isInteger(toIndex) ||
      index < 0 ||
      index >= this.playlist.length ||
      toIndex < 0 ||
      toIndex >= this.playlist.length
    ) {
      return;
    }
    const [item] = this.playlist.splice(index, 1);
    if (item) {
      this.playlist.splice(toIndex, 0, item);
      this.io.of(this.roomId).emit("playlist", this.playlist);
    }
  }

  private onDisconnect(socket: Socket): void {
    // Only remove from roster if this socket is still the active socket for clientId
    if (this.socketIdMap[socket.clientId] === socket.id) {
      delete this.socketIdMap[socket.clientId];
      this.roster = this.roster.filter((user) => user.id !== socket.clientId);
      this.io.of(this.roomId).emit("roster", this.getRosterForApp());
    }
  }

  public destroy(): void {
    if (this.tsInterval) {
      clearInterval(this.tsInterval);
      this.tsInterval = undefined;
    }
    if (this.preventTSTimer) {
      clearTimeout(this.preventTSTimer);
      this.preventTSTimer = undefined;
    }
    const nsp = this.io.of(this.roomId);
    nsp.disconnectSockets(true);
    nsp.removeAllListeners();
    this.io._nsps.delete(this.roomId);
  }
}
