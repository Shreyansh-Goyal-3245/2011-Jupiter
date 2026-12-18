import {
  LanGameAction,
  LanInviteNotice,
  LanLobbyState,
  LanPlayerInfo,
  LanRoomInfo,
  NetMatchState,
  NetPlayerPose,
  OnlineSavedSessionSummary,
} from './types';

export type LanMatchEvent =
  | {
      kind: 'match_started';
      room: LanRoomInfo;
      localSlotIndex: number;
      initialState?: NetMatchState | null;
    }
  | {
      kind: 'match_rejoin';
      room: LanRoomInfo;
      localSlotIndex: number;
      latestMatchState: NetMatchState | null;
    }
  | { kind: 'state_sync'; state: NetMatchState }
  | { kind: 'client_pose'; pose: NetPlayerPose }
  | { kind: 'client_action'; action: LanGameAction }
  | { kind: 'saved_session_ack'; partyName: string; saveId: string }
  | { kind: 'kicked'; roomName: string };

const CLIENT_ID_STORAGE_KEY = 'jupiter2011_lan_client_id';

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'crew_srv';
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.trim().length > 0) return existing.trim();
    const migratedSession = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (migratedSession && migratedSession.trim().length > 0) {
      window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, migratedSession.trim());
      return migratedSession.trim();
    }
    const created = `crew_${Math.random().toString(36).slice(2, 8)}${Date.now()
      .toString(36)
      .slice(-4)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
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
  private pendingPgToken: string | null = null;
  private pendingAccountMode: 'guest' | 'jupiter' | 'planet_games' = 'guest';

  private state: LanLobbyState = {
    connected: false,
    reconnecting: false,
    clientId: getOrCreateClientId(),
    username: 'CREW-101',
    accountMode: 'guest',
    planetGamesUserId: null,
    pgUsernameKey: null,
    lanUrls: [],
    playersOnline: [],
    rooms: [],
    currentRoom: null,
    pendingInvite: null,
    savedSessions: [],
    savedSessionsCorruptCount: 0,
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

  public connect(username: string, pgToken?: string, accountMode: 'guest' | 'jupiter' | 'planet_games' = 'guest'): void {
    const cleanName = username.trim().slice(0, 18) || this.state.username;
    this.enabled = true;
    this.pendingPgToken = pgToken?.trim() || null;
    this.pendingAccountMode = accountMode;

    if (this.isStaticHosting()) {
      // Allow LAN on static hosting via Cloudflare Workers + Durable Objects
      // WebSocket URL is configured via VITE_LAN_WS_URL environment variable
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

  private getLanBaseUrl(): string {
    if (typeof window === 'undefined') return '';
    const configured = (window as any).VITE_LAN_WS_URL || import.meta.env?.VITE_LAN_WS_URL;
    if (configured) return configured.replace(/\/$/, '');
    // On localhost dev, use the local server. On production, use the Cloudflare Worker.
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'http://localhost:3000';
    }
    return 'https://jupiter-lan.shreyansh-goyal-3245.workers.dev';
  }

  private getWsUrl(): string {
    const base = this.getLanBaseUrl();
    if (base) return `${base.replace(/^http/, 'ws')}/ws`;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private getApiUrl(path: string): string {
    const base = this.getLanBaseUrl();
    if (base) return `${base}${path}`;
    return path;
  }

  public disconnect(): void {
    this.enabled = false;
    this.pendingPgToken = null;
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
      savedSessions: [],
      savedSessionsCorruptCount: 0,
      error: null,
    });
  }

  private async refreshLanInfo(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch(this.getApiUrl('/api/lan-info'));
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

    const wsUrl = this.getWsUrl();
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.send({
        type: 'hello',
        clientId: this.state.clientId,
        username: this.state.username,
        pgToken: this.pendingPgToken,
        accountMode: this.pendingAccountMode,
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
        const assignedId = String(msg.clientId || this.state.clientId);
        try {
          window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, assignedId);
        } catch {
          // ignore
        }
        this.setState({
          clientId: assignedId,
          username: String(msg.username || this.state.username),
          accountMode: (msg.accountMode as 'guest' | 'jupiter' | 'planet_games') ?? 'guest',
          planetGamesUserId: typeof msg.planetGamesUserId === 'string' ? msg.planetGamesUserId : null,
          pgUsernameKey: typeof msg.pgUsernameKey === 'string' ? msg.pgUsernameKey : null,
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
      } else if (type === 'saved_sessions_list') {
        const sessions = Array.isArray(msg.sessions)
          ? (msg.sessions as OnlineSavedSessionSummary[])
          : [];
        const corruptCount = Number(msg.corruptCount || 0);
        this.setState({
          savedSessions: sessions,
          savedSessionsCorruptCount: Number.isFinite(corruptCount) ? corruptCount : 0,
        });
      } else if (type === 'saved_session_created') {
        const created = msg.session as OnlineSavedSessionSummary | undefined;
        if (created && created.saveId) {
          const rest = this.state.savedSessions.filter((s) => s.saveId !== created.saveId);
          this.setState({
            savedSessions: [created, ...rest],
            error: null,
          });
          this.emitMatch({
            kind: 'saved_session_ack',
            partyName: created.partyName,
            saveId: created.saveId,
          });
        }
      } else if (type === 'invite') {
        const notice: LanInviteNotice = {
          fromUsername: String(msg.fromUsername || 'CREW'),
          roomId: String(msg.roomId || ''),
          inviteCode: String(msg.inviteCode || ''),
          roomName: String(msg.roomName || 'PARTY'),
          timestamp: Number(msg.timestamp || Date.now()),
        };
        this.setState({ pendingInvite: notice });
      } else if (type === 'error') {
        this.setState({ error: String(msg.message || 'Network error') });
      } else if (type === 'kicked') {
        this.setState({
          currentRoom: null,
          error: `Removed from ${String(msg.roomName || 'room')} by owner.`,
        });
        this.emitMatch({ kind: 'kicked', roomName: String(msg.roomName || 'room') });
      } else if (type === 'match_started') {
        const room = msg.room as LanRoomInfo;
        const localSlotIndex = Number(msg.localSlotIndex || 0);
        const initialState = (msg.initialState as NetMatchState | null) ?? null;
        this.setState({ currentRoom: room, error: null });
        this.emitMatch({ kind: 'match_started', room, localSlotIndex, initialState });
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

  public joinByInviteCode(inviteCode: string): void {
    const clean = inviteCode.trim().toUpperCase();
    if (!clean) return;
    this.setState({ error: null, pendingInvite: null });
    this.send({ type: 'join_room', inviteCode: clean });
  }

  public transferHost(targetId: string): void {
    this.send({ type: 'transfer_host', targetId });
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

  public requestSavedSessions(): void {
    this.send({ type: 'request_saved_sessions' });
  }

  public saveOnlineSession(partyName: string, matchState: NetMatchState): void {
    this.setState({ error: null });
    this.send({ type: 'save_online_session', partyName, matchState });
  }

  public openSavedSession(saveId: string): void {
    this.setState({ error: null, pendingInvite: null });
    this.send({ type: 'open_saved_session', saveId });
  }

  public kickSavedMember(saveId: string, targetClientId: string): void {
    this.setState({ error: null });
    this.send({ type: 'kick_saved_member', saveId, targetClientId });
  }

  public restoreSavedMember(saveId: string, targetClientId: string): void {
    this.setState({ error: null });
    this.send({ type: 'restore_saved_member', saveId, targetClientId });
  }

  public deleteSavedSession(saveId: string): void {
    this.setState({ error: null });
    this.send({ type: 'delete_saved_session', saveId });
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

  // =========================================================================
  // Planet Games Account API
  // =========================================================================

  public async verifyPgToken(token: string): Promise<{ ok: boolean; account?: { usernameKey: string; username: string; displayName?: string | null }; error?: string }> {
    try {
      const res = await fetch(this.getApiUrl('/api/account/verify-pg'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Verification failed' };
      return { ok: true, account: data.account };
    } catch {
      return { ok: false, error: 'Network error verifying token' };
    }
  }

  public async linkAccount(
    jupiterClientId: string,
    pgUsernameKey: string,
    pgUsername: string,
    pgDisplayName?: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(this.getApiUrl('/api/account/link'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jupiterClientId, pgUsernameKey, pgUsername, pgDisplayName }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Link failed' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error linking account' };
    }
  }

  public async unlinkAccount(jupiterClientId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(this.getApiUrl('/api/account/unlink'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jupiterClientId }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Unlink failed' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error unlinking account' };
    }
  }

  public async getAccountStatus(clientId: string): Promise<{
    ok: boolean;
    accountMode?: 'guest' | 'jupiter' | 'planet_games';
    planetGamesUserId?: string | null;
    pgUsernameKey?: string | null;
    pgUsername?: string | null;
    linked?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch(this.getApiUrl(`/api/account/status/${encodeURIComponent(clientId)}`));
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Status failed' };
      return {
        ok: true,
        accountMode: data.accountMode,
        planetGamesUserId: data.planetGamesUserId,
        pgUsernameKey: data.pgUsernameKey,
        pgUsername: data.pgUsername,
        linked: data.linked,
      };
    } catch {
      return { ok: false, error: 'Network error getting status' };
    }
  }
}

export const lanClient = new LanNetworkClient();
