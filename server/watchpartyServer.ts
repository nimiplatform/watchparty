/**
 * Genuine upstream zero-DB WatchParty Express 5 + Socket.IO 4.8 server,
 * packaged for embedded local / LAN hosting inside Nimi Native Electron.
 */

import http from "node:http";
import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";
import compression from "compression";
import cors from "cors";
import express, { type Express } from "express";
import { Server as SocketIOServer } from "socket.io";
import { loadWordLists, makeRoomName, type WordLists } from "./moniker.js";
import { Room } from "./room.js";
import type { RoomSummary } from "./types.js";

export interface WatchPartyServerOptions {
  readonly appRoot: string;
  readonly host?: string;
  readonly port?: number;
  readonly staticDir?: string;
}

export interface WatchPartyServerInfo {
  readonly host: string;
  readonly port: number;
  readonly origin: string;
  readonly lanEnabled: boolean;
  readonly lanUrls: readonly string[];
  readonly roomCount: number;
}

export function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

export class WatchPartyServer {
  private readonly appRoot: string;
  private readonly staticDir: string | undefined;
  private readonly words: WordLists;
  private host: string;
  private requestedPort: number;

  private app: Express | null = null;
  private httpServer: http.Server | null = null;
  private io: SocketIOServer | null = null;
  private readonly rooms = new Map<string, Room>();
  private boundPort = 0;

  constructor(options: WatchPartyServerOptions) {
    this.appRoot = options.appRoot;
    this.host = options.host ?? "127.0.0.1";
    this.requestedPort = options.port ?? 0;
    this.staticDir = options.staticDir;
    this.words = loadWordLists(this.appRoot);
  }

  public async start(overrides?: { readonly host?: string; readonly port?: number }): Promise<WatchPartyServerInfo> {
    if (this.httpServer) {
      return this.getInfo();
    }
    if (overrides?.host) this.host = overrides.host;
    if (overrides?.port !== undefined) this.requestedPort = overrides.port;

    const app = express();
    const httpServer = http.createServer(app);
    const io = new SocketIOServer(httpServer, {
      cors: { origin: "*" },
      transports: ["websocket", "polling"],
    });

    app.use(cors());
    app.use(express.json({ limit: "1mb" }));
    app.use(compression());

    app.get("/ping", (_req, res) => {
      res.json("pong");
    });

    app.get("/health", (_req, res) => {
      res.json({
        ok: true,
        ...this.getInfo(),
        clients: io.engine.clientsCount,
      });
    });

    app.get("/listRooms", (_req, res) => {
      res.json(this.listRooms());
    });

    app.post("/createRoom", (req, res) => {
      const customName =
        typeof req.body?.roomName === "string"
          ? req.body.roomName
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9-]+/g, "-")
              .replace(/^-+|-+$/g, "")
              .slice(0, 64)
          : "";
      const video =
        typeof req.body?.video === "string" ? req.body.video.slice(0, 20_000) : "";
      const playlist = Array.isArray(req.body?.playlist)
        ? req.body.playlist
            .filter((item: unknown): item is string => typeof item === "string" && item.length > 0 && item.length <= 20_000)
            .slice(0, 25)
        : [];

      const created = this.createRoom({
        ...(customName ? { roomName: customName } : {}),
        ...(video ? { video } : {}),
        ...(playlist.length > 0 ? { playlist } : {}),
      });
      res.json({ name: created.roomName, roomId: created.roomId });
    });

    // Optional built client static serving so a 2nd LAN browser can open http://<LAN-IP>:<port>/?room=<slug>
    if (this.staticDir && existsSync(path.join(this.staticDir, "index.html"))) {
      app.use(express.static(this.staticDir));
      app.get("/", (_req, res) => {
        res.sendFile(path.join(this.staticDir!, "index.html"));
      });
    }

    this.app = app;
    this.httpServer = httpServer;
    this.io = io;

    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        httpServer.off("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        httpServer.off("error", onError);
        const addr = httpServer.address();
        if (addr && typeof addr === "object") {
          this.boundPort = addr.port;
        }
        resolve();
      };
      httpServer.once("error", onError);
      httpServer.once("listening", onListening);
      httpServer.listen(this.requestedPort, this.host);
    });

    return this.getInfo();
  }

  public createRoom(options: {
    readonly roomName?: string;
    readonly video?: string;
    readonly playlist?: readonly string[];
  } = {}): RoomSummary {
    if (!this.io) {
      throw new Error("WatchPartyServer must be started before creating rooms.");
    }

    let slug = options.roomName?.trim().replace(/^\/+/, "") ?? "";
    if (slug && this.rooms.has(`/${slug}`)) {
      return this.rooms.get(`/${slug}`)!.getSummary();
    }

    if (!slug) {
      for (let attempt = 0; attempt < 25; attempt += 1) {
        const candidate = makeRoomName(this.words);
        if (!this.rooms.has(`/${candidate}`)) {
          slug = candidate;
          break;
        }
      }
      if (!slug) {
        slug = `party-${Date.now().toString(36)}`;
      }
    }

    const roomId = `/${slug}`;
    const room = new Room(this.io, roomId);
    if (options.video) {
      room.video = options.video;
      room.paused = true;
    }
    if (options.playlist) {
      for (const item of options.playlist) {
        room.playlistAdd(null, item);
      }
    }
    this.rooms.set(roomId, room);
    return room.getSummary();
  }

  public getRoom(roomIdOrName: string): Room | undefined {
    const key = roomIdOrName.startsWith("/") ? roomIdOrName : `/${roomIdOrName}`;
    return this.rooms.get(key);
  }

  public listRooms(): RoomSummary[] {
    return Array.from(this.rooms.values()).map((room) => room.getSummary());
  }

  public getInfo(): WatchPartyServerInfo {
    const port = this.boundPort || this.requestedPort;
    const lanEnabled = this.host === "0.0.0.0";
    const origin = `http://127.0.0.1:${port}`;
    const lanUrls = lanEnabled
      ? getLanAddresses().map((ip) => `http://${ip}:${port}`)
      : [];
    return {
      host: this.host,
      port,
      origin,
      lanEnabled,
      lanUrls,
      roomCount: this.rooms.size,
    };
  }

  public async stop(): Promise<void> {
    for (const room of this.rooms.values()) {
      room.destroy();
    }
    this.rooms.clear();

    const activeIo = this.io;
    const activeHttp = this.httpServer;
    this.io = null;
    this.httpServer = null;
    this.app = null;
    this.boundPort = 0;

    if (activeIo) {
      await new Promise<void>((resolve) => {
        activeIo.close(() => resolve());
      });
    } else if (activeHttp) {
      await new Promise<void>((resolve) => {
        activeHttp.close(() => resolve());
      });
    }
  }
}
