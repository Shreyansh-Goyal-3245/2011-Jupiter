import {
  LanGameAction,
  LanInviteNotice,
  LanLobbyState,
  LanPlayerInfo,
  LanRoomInfo,
  NetMatchState,
  NetPlayerPose,
} from './types';

export type LanMatchEvent =
  | { kind: 'match_started'; room: LanRoomInfo; localSlotIndex: number }
  | {
      kind: 'match_rejoin';
      room: LanRoomInfo;
      localSlotIndex: number;
      latestMatchState: NetMatchState | null;
    }
  | { kind: 'state_sync'; state: NetMatchState }
  | { kind: 'client_pose'; pose: NetPlayerPose }
  | { kind: 'client_action'; action: LanGameAction }
  | { kind: 'kicked'; roomName: string };

const CLIENT_ID_STORAGE_KEY = 'jupiter2011_lan_client_id';

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'crew_srv';
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = `crew_${Math.random().toString(36).slice(2, 8)}${Date.now()
      .toString(36)
      .slice(-3)}`;
    window.sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `crew_${Math.random().toString(36).slice(2, 9)}`;
  }
}

class LanNetworkClient {
  private ws: WebSocket | null = null;
  private enabled = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private lobbyListeners = new Set<(state: LanLobbyState) => void>();
  private matchListeners = new Set<(event: LanMatchEvent) => void>();
  private lanInfoFetched = false;

  private state: LanLobbyState = {
    connected: false,
    reconnecting: false,
    clientId: getOrCreateClientId(),
    username: 'CREW-101',
    lanUrls: [],
    playersOnline: [],
    rooms: [],
    currentRoom: null,
    pendingInvite: null,
    error: null,
  };

  private maxReconnectAttempts = 8;

  public getState(): LanLobbyState {
    return this.state;
  }

  public subscribe(cb: (state: LanLobbyState) => void): () => void {
    this.lobbyListeners.add(cb);
    cb(this.state);
    return () => {
      this.lobbyListeners.delete(cb);
    };
  }

  public onMatchEvent(cb: (event: LanMatchEvent) => void): () => void {
    this.matchListeners.add(cb);
    return () => {
      this.matchListeners.delete(cb);
    };
  }

  private emitLobby(): void {
    for (const cb of this.lobbyListeners) {
      cb(this.state);
    }
  }

  private emitMatch(ev: LanMatchEvent): void {
    for (const cb of this.matchListeners) {
      cb(ev);
    }
  }

  private setState(patch: Partial<LanLobbyState>): void {
    this.state = { ...this.state, ...patch };
    this.emitLobby();
  }

  public connect(username: string): void {
    const cleanName = username.trim().slice(0, 18) || this.state.username;
    this.enabled = true;

    // Cloudflare Pages / GitHub Pages / Netlify / Vercel are static hosts.
    // They cannot run a WebSocket server. LAN multiplayer requires self-hosting
    // server.ts on the same network. Fail fast with a clear message instead of
    // an infinite "CONNECTING..." reconnect loop.
    if (this.isStaticHosting()) {
      this.setState({
        connected: false,
        reconnecting: false,
        error:
          'LAN multiplayer unavailable on this static deployment. Self-host server.ts on your network for LAN co-op.',
      });
      return;
    }

    if (!this.lanInfoFetched) {
      this.lanInfoFetched = true;
      void this.refreshLanInfo();
    }

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      if (cleanName !== this.state.username) {
        this.setUsername(cleanName);
      }
      return;
    }

    this.state = { ...this.state, username: cleanName };
    this.openSocket();
  }

  private isStaticHosting(): boolean {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname;
    return (
      host.endsWith('.pages.dev') ||
      host.endsWith('.github.io') ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.vercel.app')
    );
  }

  public disconnect(): void {
    this.enabled = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'leave_room' }));
      } catch {
        // ignore
      }
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setState({
      connected: false,
      reconnecting: false,
      playersOnline: [],
      rooms: [],
      currentRoom: null,
      pendingInvite: null,
      error: null,
    });
  }

  private async refreshLanInfo(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch('/api/lan-info');
      if (!res.ok) return;
      const data = (await res.json()) as { urls?: string[] };
      if (Array.isArray(data.urls)) {
        this.setState({ lanUrls: data.urls });
      }
    } catch {
      // ignore offline probe error
    }
  }

  private openSocket(): void {
    if (!this.enabled || typeof window === 'undefined') return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.send({
        type: 'hello',
        clientId: this.state.clientId,
        username: this.state.username,
      });
      this.setState({
        connected: true,
        reconnecting: false,
        error: null,
      });
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'welcome') {
        this.setState({
          clientId: String(msg.clientId || this.state.clientId),
          username: String(msg.username || this.state.username),
        });
      } else if (type === 'lobby_state') {
        const playersOnline = (msg.playersOnline as LanPlayerInfo[]) || [];
        const rooms = (msg.rooms as LanRoomInfo[]) || [];
        const currentRoom =
          rooms.find((r) => r.players.some((p) => p.id === this.state.clientId)) ?? null;
        this.setState({
          playersOnline,
          rooms,
          currentRoom,
          error: null,
        });
      } else if (type === 'invite') {
        const notice: LanInviteNotice = {
          fromUsername: String(msg.fromUsername || 'CREW'),
          roomId: String(msg.roomId || ''),
          roomName: String(msg.roomName || 'ROOM'),
          timestamp: Number(msg.timestamp || Date.now()),
        };
        this.setState({ pendingInvite: notice });
      } else if (type === 'error') {
        this.setState({ error: String(msg.message || 'Network error') });
      } else if (type === 'kicked') {
        this.setState({
          currentRoom: null,
          error: `Removed from ${String(msg.roomName || 'room')} by host.`,
        });
        this.emitMatch({ kind: 'kicked', roomName: String(msg.roomName || 'room') });
      } else if (type === 'match_started') {
        const room = msg.room as LanRoomInfo;
        const localSlotIndex = Number(msg.localSlotIndex || 0);
        this.setState({ currentRoom: room, error: null });
        this.emitMatch({ kind: 'match_started', room, localSlotIndex });
      } else if (type === 'match_rejoin') {
        const room = msg.room as LanRoomInfo;
        const localSlotIndex = Number(msg.localSlotIndex || 0);
        const latestMatchState = (msg.latestMatchState as NetMatchState | null) ?? null;
        this.setState({ currentRoom: room, error: null });
        this.emitMatch({ kind: 'match_rejoin', room, localSlotIndex, latestMatchState });
      } else if (type === 'state_sync') {
        if (msg.state) {
          this.emitMatch({ kind: 'state_sync', state: msg.state as NetMatchState });
        }
      } else if (type === 'client_pose') {
        if (msg.pose) {
          this.emitMatch({ kind: 'client_pose', pose: msg.pose as NetPlayerPose });
        }
      } else if (type === 'client_action') {
        if (msg.action) {
          this.emitMatch({ kind: 'client_action', action: msg.action as LanGameAction });
        }
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.enabled) return;

      // Stop retrying after too many attempts — the LAN server is unreachable
      // (not running, wrong network, or blocked). Show a clear error instead of
      // an infinite reconnect loop.
      if (this.reconnectAttempt >= this.maxReconnectAttempts) {
        this.setState({
          connected: false,
          reconnecting: false,
          error:
            'Unable to reach LAN server. Make sure server.ts is running on this network and devices are on the same Wi-Fi.',
        });
        return;
      }

      const delay = Math.min(5000, 700 + this.reconnectAttempt * 600);
      this.reconnectAttempt += 1;
      this.setState({ connected: false, reconnecting: true });
      this.reconnectTimer = setTimeout(() => {
        this.openSocket();
      }, delay);
    };

    ws.onerror = () => {
      // handled cleanly by onclose reconnect cycle
    };
  }

  private send(payload: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  public setUsername(username: string): void {
    const clean = username.trim().slice(0, 18);
    if (!clean) return;
    this.setState({ username: clean });
    this.send({ type: 'set_username', username: clean });
  }

  public createRoom(roomName: string): void {
    this.setState({ error: null });
    this.send({ type: 'create_room', roomName });
  }

  public joinRoom(roomId: string): void {
    this.setState({ error: null, pendingInvite: null });
    this.send({ type: 'join_room', roomId });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public kickPlayer(targetId: string): void {
    this.send({ type: 'kick_player', targetId });
  }

  public invitePlayer(targetId: string): void {
    this.send({ type: 'invite_player', targetId });
  }

  public toggleReady(): void {
    this.send({ type: 'toggle_ready' });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public returnRoomToLobby(): void {
    this.send({ type: 'return_room_to_lobby' });
  }

  public dismissInvite(): void {
    this.setState({ pendingInvite: null });
  }

  public clearError(): void {
    this.setState({ error: null });
  }

  public sendMatchState(state: NetMatchState): void {
    this.send({ type: 'state_sync', state });
  }

  public sendClientPose(pose: NetPlayerPose): void {
    this.send({ type: 'client_pose', pose });
  }

  public sendClientAction(action: LanGameAction): void {
    this.send({ type: 'client_action', action });
  }
}

export const lanClient = new LanNetworkClient();
