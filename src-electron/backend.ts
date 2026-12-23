import path from 'node:path';
import { WatchPartyServer, type WatchPartyServerInfo } from '../server/watchpartyServer.js';
import type { RoomSummary } from '../server/types.js';

export const NIMI_WATCHPARTY_API_PREFIX = '/api/nimi-watchparty/';

export function isNimiWatchPartyApiPath(pathname: string): boolean {
  return pathname.startsWith(NIMI_WATCHPARTY_API_PREFIX);
}

export function resolveRendererAssetPath(baseDir: string, pathname: string): string | null {
  const decoded = decodeURIComponent(pathname || '/');
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, relative);
  const root = path.resolve(baseDir);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    return null;
  }
  return resolved;
}

export class WatchPartyElectronBackend {
  private readonly appRoot: string;
  private server: WatchPartyServer;
  private readyPromise: Promise<WatchPartyServerInfo> | null = null;
  private lanEnabled = false;

  constructor(appRoot: string) {
    this.appRoot = appRoot;
    this.server = new WatchPartyServer({
      appRoot,
      host: '127.0.0.1',
      port: 0,
      staticDir: path.join(appRoot, 'dist', 'renderer'),
    });
  }

  public async waitForReady(): Promise<WatchPartyServerInfo> {
    if (!this.readyPromise) {
      this.readyPromise = this.server.start();
    }
    return this.readyPromise;
  }

  public getInfo(): WatchPartyServerInfo {
    return this.server.getInfo();
  }

  public async createRoom(options: {
    readonly roomName?: string;
    readonly video?: string;
    readonly playlist?: readonly string[];
  } = {}): Promise<RoomSummary> {
    await this.waitForReady();
    return this.server.createRoom(options);
  }

  public async listRooms(): Promise<RoomSummary[]> {
    await this.waitForReady();
    return this.server.listRooms();
  }

  /**
   * Restarts the embedded WatchParty server on `0.0.0.0` (LAN) or `127.0.0.1` (loopback-only).
   */
  public async setLanEnabled(enabled: boolean): Promise<WatchPartyServerInfo> {
    if (this.lanEnabled === enabled && this.readyPromise) {
      return this.waitForReady();
    }
    await this.stop();
    this.lanEnabled = enabled;
    this.server = new WatchPartyServer({
      appRoot: this.appRoot,
      host: enabled ? '0.0.0.0' : '127.0.0.1',
      port: 0,
      staticDir: path.join(this.appRoot, 'dist', 'renderer'),
    });
    this.readyPromise = this.server.start();
    return this.readyPromise;
  }

  public async stop(): Promise<void> {
    this.readyPromise = null;
    await this.server.stop();
  }
}
