// @vitest-environment node
import crypto from "node:crypto";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { io as ioClient, type Socket } from "socket.io-client";
import { WatchPartyServer } from "../../server/watchpartyServer";
import type { ChatMessage, HostState, PlaylistVideo, RoomUser } from "../../server/types";

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate?: (payload: T) => boolean,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);
    const handler = (payload: T) => {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

describe("Upstream zero-DB WatchParty Express + Socket.IO server (real multi-client sync)", () => {
  const servers: WatchPartyServer[] = [];
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const sock of sockets.splice(0)) {
      sock.disconnect();
    }
    for (const srv of servers.splice(0)) {
      await srv.stop();
    }
  });

  it("creates rooms with authentic moniker slugs and synchronizes host, play, pause, seek, chat, playlist, and roster across 2 real Socket.IO clients", async () => {
    const server = new WatchPartyServer({
      appRoot: process.cwd(),
      host: "127.0.0.1",
      port: 0,
    });
    servers.push(server);

    const info = await server.start();
    expect(info.port).toBeGreaterThan(0);
    expect(info.origin).toBe(`http://127.0.0.1:${info.port}`);
    expect(info.lanEnabled).toBe(false);

    // 1. Verify /ping & POST /createRoom & GET /listRooms over real HTTP
    const pingRes = await fetch(`${info.origin}/ping`);
    expect(pingRes.status).toBe(200);
    expect(await pingRes.json()).toBe("pong");

    const createRes = await fetch(`${info.origin}/createRoom`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as { name: string; roomId: string };
    expect(created.name).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/i);

    const listRes = await fetch(`${info.origin}/listRooms`);
    const listed = (await listRes.json()) as Array<{ roomName: string }>;
    expect(listed.some((r) => r.roomName === created.name)).toBe(true);

    // 2. Connect TWO real Socket.IO clients to the room namespace
    const clientAId = crypto.randomUUID();
    const clientBId = crypto.randomUUID();

    const clientA = ioClient(`${info.origin}/${created.name}`, {
      query: { clientId: clientAId },
      transports: ["websocket"],
    });
    const clientB = ioClient(`${info.origin}/${created.name}`, {
      query: { clientId: clientBId },
      transports: ["websocket"],
    });
    sockets.push(clientA, clientB);

    await Promise.all([
      waitForEvent<void>(clientA, "connect"),
      waitForEvent<void>(clientB, "connect"),
    ]);

    // Verify room roster contains both real connected clients
    const room = server.getRoom(created.name);
    expect(room).toBeDefined();
    expect(room!.roster.map((u) => u.id).sort()).toEqual([clientAId, clientBId].sort());

    // 3. Display name sync (CMD:name -> REC:nameMap)
    const nameMapPromise = waitForEvent<Record<string, string>>(clientB, "REC:nameMap");
    clientA.emit("CMD:name", "Director Alice");
    const nameMap = await nameMapPromise;
    expect(nameMap[clientAId]).toBe("Director Alice");

    // 4. Host video sync (CMD:host -> REC:host)
    const hostPromise = waitForEvent<HostState>(clientB, "REC:host");
    clientA.emit("CMD:host", "https://example.invalid/nocturne-station-9.mp4");
    const hostState = await hostPromise;
    expect(hostState.video).toBe("https://example.invalid/nocturne-station-9.mp4");
    expect(hostState.paused).toBe(false);
    expect(hostState.videoTS).toBe(0);

    // 5. Seek sync (CMD:seek -> REC:seek)
    const seekPromise = waitForEvent<number>(clientB, "REC:seek");
    clientA.emit("CMD:seek", 42.5);
    const syncedSeek = await seekPromise;
    expect(syncedSeek).toBe(42.5);
    expect(room!.videoTS).toBe(42.5);

    // 6. Pause sync (CMD:pause -> REC:pause)
    const pausePromise = waitForEvent<void>(clientB, "REC:pause");
    clientA.emit("CMD:pause");
    await pausePromise;
    expect(room!.paused).toBe(true);

    // 7. Play sync from Client B -> Client A (CMD:play -> REC:play)
    const playPromise = waitForEvent<string>(clientA, "REC:play");
    clientB.emit("CMD:play");
    const playingVideo = await playPromise;
    expect(playingVideo).toBe("https://example.invalid/nocturne-station-9.mp4");
    expect(room!.paused).toBe(false);

    // 8. Real-time chat sync (CMD:chat -> REC:chat)
    const chatPromise = waitForEvent<ChatMessage>(
      clientB,
      "REC:chat",
      (m) => !m.cmd && m.id === clientAId,
    );
    clientA.emit("CMD:chat", "That crane shot over Station 9 is iconic!");
    const chatMsg = await chatPromise;
    expect(chatMsg.id).toBe(clientAId);
    expect(chatMsg.msg).toBe("That crane shot over Station 9 is iconic!");
    expect(typeof chatMsg.timestamp).toBe("string");

    // 9. Playlist sync (CMD:playlistAdd -> playlist)
    const playlistPromise = waitForEvent<PlaylistVideo[]>(clientB, "playlist");
    clientA.emit("CMD:playlistAdd", "https://example.invalid/paper-cranes.mp4");
    const playlist = await playlistPromise;
    expect(playlist).toHaveLength(1);
    expect(playlist[0]!.url).toBe("https://example.invalid/paper-cranes.mp4");

    // 10. Clean disconnect updates peer roster on Client A
    const rosterAfterLeavePromise = waitForEvent<RoomUser[]>(clientA, "roster");
    clientB.disconnect();
    const rosterAfterLeave = await rosterAfterLeavePromise;
    expect(rosterAfterLeave.map((u) => u.id)).toEqual([clientAId]);

    // 11. Clean server stop closes all rooms & listeners cleanly
    await server.stop();
    expect(server.listRooms()).toHaveLength(0);
    // Remove from afterEach list since already stopped cleanly
    servers.pop();
  });

  it("rejects non-UUID clientId handshake per upstream WatchParty prototype-pollution guard", async () => {
    const server = new WatchPartyServer({
      appRoot: path.resolve(process.cwd()),
      host: "127.0.0.1",
      port: 0,
    });
    servers.push(server);
    const info = await server.start();
    const room = server.createRoom({ roomName: "uuid-guard-room" });

    const badClient = ioClient(`${info.origin}/${room.roomName}`, {
      query: { clientId: "__proto__" },
      transports: ["websocket"],
      reconnection: false,
    });
    sockets.push(badClient);

    const err = await waitForEvent<Error>(badClient, "connect_error");
    expect(err.message).toMatch(/Invalid clientId/i);
  });
});
