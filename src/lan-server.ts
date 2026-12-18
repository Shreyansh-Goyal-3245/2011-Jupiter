interface RoomMember {
  id: string;
  username: string;
  slotIndex: number;
  ready: boolean;
  connected: boolean;
}

interface SavedCrewMemberRecord {
  clientId: string;
  username: string;
  slotIndex: number;
  kicked: boolean;
  planetGamesUserId?: string | null;
}

interface SavedMatchPlayerLike {
  slotIndex: number;
  username?: string;
  [key: string]: unknown;
}

interface SavedMatchStateLike {
  roomId?: string;
  phase?: string;
  elapsedSeconds?: number;
  keysDefeated?: number;
  keysRequired?: number;
  currentMissionIdx?: number;
  escapePhase?: boolean;
  players: SavedMatchPlayerLike[];
  preservedPlayers?: SavedMatchPlayerLike[];
  keys?: unknown[];
  [key: string]: unknown;
}

interface OnlineSavedSessionRecord {
  saveId: string;
  partyName: string;
  inviteCode: string;
  ownerClientId: string;
  ownerUsername: string;
  allowedCrew: SavedCrewMemberRecord[];
  matchState: SavedMatchStateLike;
  savedAt: number;
  updatedAt: number;
}

interface RoomRecord {
  id: string;
  inviteCode: string;
  name: string;
  hostId: string;
  status: 'waiting' | 'playing';
  maxPlayers: number;
  createdAt: number;
  players: RoomMember[];
  latestMatchState: unknown | null;
  savedSessionId?: string | null;
  originalOwnerId?: string | null;
}

interface ClientRecord {
  id: string;
  username: string;
  roomId: string | null;
  connected: boolean;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  planetGamesUserId?: string | null;
  accountMode?: 'guest' | 'jupiter' | 'planet_games';
  pgUsernameKey?: string | null;
}

interface AccountLinkRecord {
  jupiter_client_id: string;
  pg_username_key: string;
  pg_username: string;
  pg_display_name?: string | null;
  linked_at: number;
  updated_at: number;
}

interface JupiterProfileRecord {
  username: string;
  display_name?: string | null;
  avatar?: string;
  created_at: number;
  updated_at: number;
  last_active_at: number;
}

const RECONNECT_GRACE_MS = 30_000;

interface ServerEnvConfig {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  PLANET_GAMES_VERIFY_URL?: string;
}

let activeServerEnv: ServerEnvConfig = {};

function setServerEnv(env: ServerEnvConfig | undefined): void {
  if (env && typeof env === 'object') {
    activeServerEnv = env;
  }
}

function getServerEnv(key: keyof ServerEnvConfig): string {
  const fromWorker = activeServerEnv[key];
  if (typeof fromWorker === 'string' && fromWorker.length > 0) return fromWorker;
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key] as string;
  }
  return '';
}

function supabaseHeaders(): HeadersInit {
  const anonKey = getServerEnv('SUPABASE_ANON_KEY');
  const headers: HeadersInit = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  };
  return headers;
}

async function supabaseRequest(path: string, init?: RequestInit): Promise<Response> {
  const supabaseUrl = getServerEnv('SUPABASE_URL');
  const anonKey = getServerEnv('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) {
    throw new Error('Supabase not configured on server');
  }
  const url = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${path.replace(/^\//, '')}`;
  return fetch(url, { ...init, headers: { ...supabaseHeaders(), ...(init?.headers || {}) } });
}

async function getAccountLink(jupiterClientId: string): Promise<AccountLinkRecord | null> {
  const res = await supabaseRequest(
    `jupiter2011_account_links?jupiter_client_id=eq.${encodeURIComponent(jupiterClientId)}&select=*`
  );
  if (!res.ok) return null;
  const data = (await res.json()) as AccountLinkRecord[];
  return data.length > 0 ? data[0] : null;
}

async function upsertAccountLink(link: AccountLinkRecord): Promise<void> {
  await supabaseRequest('jupiter2011_account_links', {
    method: 'POST',
    body: JSON.stringify(link),
  });
}

async function deleteAccountLink(jupiterClientId: string): Promise<void> {
  await supabaseRequest(
    `jupiter2011_account_links?jupiter_client_id=eq.${encodeURIComponent(jupiterClientId)}`,
    { method: 'DELETE' }
  );
}

async function getJupiterProfile(username: string): Promise<JupiterProfileRecord | null> {
  const res = await supabaseRequest(
    `jupiter2011_profiles?username=eq.${encodeURIComponent(username)}&select=*`
  );
  if (!res.ok) return null;
  const data = (await res.json()) as JupiterProfileRecord[];
  return data.length > 0 ? data[0] : null;
}

async function upsertJupiterProfile(profile: JupiterProfileRecord): Promise<void> {
  await supabaseRequest('jupiter2011_profiles', {
    method: 'POST',
    body: JSON.stringify(profile),
  });
}

async function verifyPlanetGamesToken(pgToken: string): Promise<{ usernameKey: string; username: string; displayName?: string | null } | null> {
  const verifyUrl = getServerEnv('PLANET_GAMES_VERIFY_URL');
  if (verifyUrl) {
    try {
      const res = await fetch(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: pgToken }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.username_key && data.username) {
          return { usernameKey: data.username_key, username: data.username, displayName: data.display_name ?? null };
        }
      }
    } catch {
      // fall through to dev-mode fallback
    }
  }
  // Dev-mode fallback: treat token as username_key directly
  if (pgToken && pgToken.length > 0) {
    return { usernameKey: pgToken, username: pgToken, displayName: null };
  }
  return null;
}

const MISSION_TITLES = [
  'Fix Electrical Panel',
  'Restore Comms',
  'Repair Exit Seals',
];

function sanitizeLabel(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-. ']/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : fallback;
}

function isValidSavedSessionRecord(raw: unknown): raw is OnlineSavedSessionRecord {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<OnlineSavedSessionRecord>;
  if (typeof s.saveId !== 'string' || !s.saveId.trim()) return false;
  if (typeof s.partyName !== 'string' || !s.partyName.trim()) return false;
  if (typeof s.inviteCode !== 'string' || !s.inviteCode.trim()) return false;
  if (typeof s.ownerClientId !== 'string' || !s.ownerClientId.trim()) return false;
  if (!Array.isArray(s.allowedCrew) || s.allowedCrew.length === 0 || s.allowedCrew.length > 4) {
    return false;
  }
  for (const m of s.allowedCrew) {
    if (!m || typeof m.clientId !== 'string' || !m.clientId.trim()) return false;
    if (typeof m.slotIndex !== 'number' || m.slotIndex < 0 || m.slotIndex > 3) return false;
  }
  if (!s.matchState || typeof s.matchState !== 'object') return false;
  if (!Array.isArray(s.matchState.players)) return false;
  return true;
}

function serializeRoom(room: RoomRecord, onlineSaves: Map<string, OnlineSavedSessionRecord>, clients?: Map<string, ClientRecord>) {
  const host = room.players.find((p) => p.id === room.hostId) ?? room.players[0];
  const linkedSave = room.savedSessionId ? onlineSaves.get(room.savedSessionId) : undefined;
  return {
    id: room.id,
    inviteCode: room.inviteCode,
    name: room.name,
    hostId: room.hostId,
    hostUsername: host ? host.username : 'Unknown',
    status: room.status,
    maxPlayers: room.maxPlayers,
    createdAt: room.createdAt,
    savedSessionId: room.savedSessionId ?? null,
    originalOwnerId: room.originalOwnerId ?? null,
    allowedCrew: linkedSave ? linkedSave.allowedCrew.map((c) => ({ ...c })) : undefined,
    players: room.players.map((p) => {
      const client = clients?.get(p.id);
      return {
        id: p.id,
        username: p.username,
        slotIndex: p.slotIndex,
        ready: p.ready,
        connected: p.connected,
        roomId: room.id,
        accountMode: client?.accountMode ?? 'guest',
        planetGamesUserId: client?.planetGamesUserId ?? null,
        pgUsernameKey: client?.pgUsernameKey ?? null,
      };
    }),
  };
}

function serializeSavedSessionForClient(
  save: OnlineSavedSessionRecord,
  clientId: string,
  rooms: Map<string, RoomRecord>
) {
  const member = save.allowedCrew.find((c) => c.clientId === clientId) ?? null;
  let callerRole: 'owner' | 'crew' | 'kicked' | 'none' = 'none';
  if (save.ownerClientId === clientId) {
    callerRole = 'owner';
  } else if (member) {
    callerRole = member.kicked ? 'kicked' : 'crew';
  }

  const activeRoom = Array.from(rooms.values()).find((r) => r.savedSessionId === save.saveId) ?? null;
  const missionIdx = Number(save.matchState.currentMissionIdx ?? 0);
  const escapePhase = Boolean(save.matchState.escapePhase);
  const missionLabel = escapePhase
    ? 'ESCAPE PHASE'
    : MISSION_TITLES[missionIdx] ?? 'MISSION ACTIVE';

  return {
    saveId: save.saveId,
    partyName: save.partyName,
    inviteCode: save.inviteCode,
    ownerClientId: save.ownerClientId,
    ownerUsername: save.ownerUsername,
    crewCount: save.allowedCrew.length,
    allowedCrew: save.allowedCrew.map((c) => ({ ...c })),
    keysDefeated: Number(save.matchState.keysDefeated ?? 0),
    keysRequired: Number(save.matchState.keysRequired ?? 3),
    missionLabel,
    escapePhase,
    elapsedSeconds: Number(save.matchState.elapsedSeconds ?? 0),
    savedAt: save.savedAt,
    updatedAt: save.updatedAt,
    callerRole,
    callerKicked: Boolean(member?.kicked && save.ownerClientId !== clientId),
    activeRoomId: activeRoom ? activeRoom.id : null,
  };
}

function makeRoomId(): string {
  return `party_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSaveId(): string {
  return `save_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeInviteCode(existingCodes: string[]): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!code) continue;
    if (!existingCodes.includes(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function validateAccessForSavedRoom(
  save: OnlineSavedSessionRecord,
  clientId: string
): { allowed: boolean; error?: string; crewMember?: SavedCrewMemberRecord } {
  const crewMember = save.allowedCrew.find((c) => c.clientId === clientId);
  if (!crewMember) {
    return {
      allowed: false,
      error: 'Access denied: only crew members from this saved mission can join.',
    };
  }
  if (crewMember.kicked && save.ownerClientId !== clientId) {
    return {
      allowed: false,
      error: 'Access denied: you were kicked from this saved mission by the owner.',
    };
  }
  return { allowed: true, crewMember };
}

export class LanServer {
  private state: any;
  private env: any;

  clients = new Map<string, ClientRecord>();
  rooms = new Map<string, RoomRecord>();
  onlineSaves = new Map<string, OnlineSavedSessionRecord>();
  savedSessionsCorruptCount = 0;
  wsToClientId = new Map<WebSocket, string>();
  clientToWs = new Map<string, WebSocket>();

  constructor(state: any, env: any) {
    setServerEnv(env);
    this.state = state;
    this.env = env;
    this.state.blockConcurrencyWhile(this.loadState());
  }

  private async loadState(): Promise<void> {
    const stored = await this.state.storage.get('onlineSaves');
    if (stored && Array.isArray(stored)) {
      for (const item of stored) {
        if (isValidSavedSessionRecord(item)) {
          this.onlineSaves.set(item.saveId, item);
        } else {
          this.savedSessionsCorruptCount += 1;
        }
      }
    }
    const corrupt = await this.state.storage.get('savedSessionsCorruptCount');
    if (typeof corrupt === 'number') {
      this.savedSessionsCorruptCount = corrupt;
    }
    const storedRooms = await this.state.storage.get('rooms');
    if (storedRooms && Array.isArray(storedRooms)) {
      for (const room of storedRooms) {
        if (room && typeof room === 'object' && room.id) {
          this.rooms.set(room.id, room as RoomRecord);
        }
      }
    }
  }

  private async persistState(): Promise<boolean> {
    try {
      await this.state.storage.put('onlineSaves', Array.from(this.onlineSaves.values()));
      await this.state.storage.put('savedSessionsCorruptCount', this.savedSessionsCorruptCount);
      await this.state.storage.put('rooms', Array.from(this.rooms.values()));
      return true;
    } catch {
      return false;
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/lan-info') {
      return Response.json({
        port: 80,
        urls: [`https://${url.host}`],
      });
    }

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        onlinePlayers: Array.from(this.clients.values()).filter((c) => c.connected).length,
        activeRooms: this.rooms.size,
        savedSessions: this.onlineSaves.size,
      });
    }

    if (url.pathname === '/api/account/verify-pg' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { token?: string };
        const token = body?.token?.trim();
        if (!token) {
          return Response.json({ ok: false, error: 'Missing pgToken' }, { status: 400 });
        }
        const verified = await verifyPlanetGamesToken(token);
        if (!verified) {
          return Response.json({ ok: false, error: 'Invalid Planet Games token' }, { status: 401 });
        }
        return Response.json({ ok: true, account: verified });
      } catch {
        return Response.json({ ok: false, error: 'Request failed' }, { status: 400 });
      }
    }

    if (url.pathname === '/api/account/link' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          jupiterClientId?: string;
          pgUsernameKey?: string;
          pgUsername?: string;
          pgDisplayName?: string | null;
        };
        if (!body?.jupiterClientId || !body?.pgUsernameKey || !body?.pgUsername) {
          return Response.json({ ok: false, error: 'Missing required fields' }, { status: 400 });
        }
        const link: AccountLinkRecord = {
          jupiter_client_id: body.jupiterClientId,
          pg_username_key: body.pgUsernameKey,
          pg_username: body.pgUsername,
          pg_display_name: body.pgDisplayName ?? null,
          linked_at: Date.now(),
          updated_at: Date.now(),
        };
        await upsertAccountLink(link);
        return Response.json({ ok: true, link });
      } catch {
        return Response.json({ ok: false, error: 'Failed to link account' }, { status: 500 });
      }
    }

    if (url.pathname.startsWith('/api/account/status/') && request.method === 'GET') {
      const clientId = url.pathname.slice('/api/account/status/'.length);
      if (!clientId) {
        return Response.json({ ok: false, error: 'Missing client ID' }, { status: 400 });
      }
      const link = await getAccountLink(clientId);
      const client = this.clients.get(clientId);
      return Response.json({
        ok: true,
        clientId,
        accountMode: client?.accountMode ?? 'guest',
        planetGamesUserId: client?.planetGamesUserId ?? null,
        pgUsernameKey: client?.pgUsernameKey ?? link?.pg_username_key ?? null,
        pgUsername: client?.pgUsernameKey ? (link?.pg_username ?? null) : null,
        linked: Boolean(link),
      });
    }

    if (url.pathname === '/api/account/unlink' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { jupiterClientId?: string };
        if (!body?.jupiterClientId) {
          return Response.json({ ok: false, error: 'Missing jupiterClientId' }, { status: 400 });
        }
        await deleteAccountLink(body.jupiterClientId);
        const client = this.clients.get(body.jupiterClientId);
        if (client) {
          client.accountMode = 'guest';
          client.planetGamesUserId = null;
          client.pgUsernameKey = null;
        }
        return Response.json({ ok: true });
      } catch {
        return Response.json({ ok: false, error: 'Failed to unlink account' }, { status: 500 });
      }
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'hello') {
      const requestedId = sanitizeLabel(
        msg.clientId,
        `crew_${Math.random().toString(36).slice(2, 9)}`,
        32
      );
      const username = sanitizeLabel(
        msg.username,
        `CREW-${requestedId.slice(-3).toUpperCase()}`,
        18
      );
      const pgToken = typeof msg.pgToken === 'string' && msg.pgToken.trim().length > 0
        ? msg.pgToken.trim()
        : null;
      const accountMode = typeof msg.accountMode === 'string'
        && (msg.accountMode === 'guest' || msg.accountMode === 'jupiter' || msg.accountMode === 'planet_games')
        ? msg.accountMode
        : 'guest';

      let pgUsernameKey: string | null = null;
      let pgUsername: string | null = null;
      let pgDisplayName: string | null = null;

      if (pgToken) {
        const verified = await verifyPlanetGamesToken(pgToken);
        if (verified) {
          pgUsernameKey = verified.usernameKey;
          pgUsername = verified.username;
          pgDisplayName = verified.displayName ?? null;
        }
      }

      // If no token but accountMode is planet_games, check for existing link
      if (!pgToken && accountMode === 'planet_games') {
        const existingLink = await getAccountLink(requestedId);
        if (existingLink) {
          pgUsernameKey = existingLink.pg_username_key;
          pgUsername = existingLink.pg_username;
          pgDisplayName = existingLink.pg_display_name ?? null;
        }
      }

      let record = this.clients.get(requestedId);
      const existingWs = this.clientToWs.get(requestedId);

      if (record) {
        if (record.disconnectTimer) {
          clearTimeout(record.disconnectTimer);
          record.disconnectTimer = null;
        }
        if (existingWs && existingWs !== ws) {
          try {
            existingWs.close();
          } catch {
            // ignore old socket close failure
          }
        }
        record.username = username;
        record.connected = true;
        record.accountMode = accountMode;
        record.planetGamesUserId = pgToken ?? pgUsernameKey ?? null;
        record.pgUsernameKey = pgUsernameKey;
      } else {
        record = {
          id: requestedId,
          username,
          roomId: null,
          connected: true,
          disconnectTimer: null,
          planetGamesUserId: pgToken ?? pgUsernameKey ?? null,
          accountMode,
          pgUsernameKey,
        };
        this.clients.set(requestedId, record);
      }

      // Persist account link if Planet Games account is verified
      if (pgUsernameKey && pgUsername) {
        const link: AccountLinkRecord = {
          jupiter_client_id: record.id,
          pg_username_key: pgUsernameKey,
          pg_username: pgUsername,
          pg_display_name: pgDisplayName,
          linked_at: Date.now(),
          updated_at: Date.now(),
        };
        try {
          await upsertAccountLink(link);
        } catch {
          // ignore Supabase errors; link lives in memory for this session
        }
      }

      this.wsToClientId.set(ws, record.id);
      this.clientToWs.set(record.id, ws);

      if (record.roomId) {
        const room = this.rooms.get(record.roomId);
        if (room) {
          const member = room.players.find((p) => p.id === record.id);
          if (member) {
            member.connected = true;
            member.username = record.username;
            if (room.originalOwnerId === record.id) {
              room.hostId = record.id;
            }
          }
        } else {
          record.roomId = null;
        }
      }

      this.sendJson(ws, {
        type: 'welcome',
        clientId: record.id,
        username: record.username,
        accountMode: record.accountMode,
        planetGamesUserId: record.planetGamesUserId ?? null,
        pgUsernameKey: record.pgUsernameKey ?? null,
      });

      this.broadcastLobbyState();
      this.sendSavedSessionsToClient(record);

      if (record.roomId) {
        const room = this.rooms.get(record.roomId);
        if (room && room.status === 'playing') {
          const member = room.players.find((p) => p.id === record.id);
          if (member) {
            this.sendJson(ws, {
              type: 'match_rejoin',
              room: serializeRoom(room, this.onlineSaves, this.clients),
              localSlotIndex: member.slotIndex,
              latestMatchState: room.latestMatchState,
            });
          }
        }
      }
      return;
    }

    const clientId = this.wsToClientId.get(ws);
    if (!clientId) return;
    const client = this.clients.get(clientId);
    if (!client) return;

    if (type === 'set_username') {
      const nextName = sanitizeLabel(msg.username, client.username, 18);
      client.username = nextName;
      if (client.roomId) {
        const room = this.rooms.get(client.roomId);
        const member = room?.players.find((p) => p.id === client.id);
        if (member) member.username = nextName;
      }
      this.broadcastLobbyState();
      return;
    }

    if (type === 'request_saved_sessions') {
      this.sendSavedSessionsToClient(client);
      return;
    }

    if (type === 'create_room') {
      if (client.roomId) {
        this.removeMemberFromRoom(client.id);
      }
      const roomName = sanitizeLabel(msg.roomName, `${client.username}'s PARTY`, 26);
      const roomId = makeRoomId();
      const inviteCode = makeInviteCode(Array.from(this.rooms.values()).map((r) => r.inviteCode));
      const room: RoomRecord = {
        id: roomId,
        inviteCode,
        name: roomName,
        hostId: client.id,
        originalOwnerId: client.id,
        savedSessionId: null,
        status: 'waiting',
        maxPlayers: 4,
        createdAt: Date.now(),
        players: [
          {
            id: client.id,
            username: client.username,
            slotIndex: 0,
            ready: false,
            connected: true,
          },
        ],
        latestMatchState: null,
      };
      this.rooms.set(roomId, room);
      client.roomId = roomId;
      await this.persistState();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'join_room') {
      const targetRoomId = String(msg.roomId || '').trim();
      const targetCode = String(msg.inviteCode || '').trim().toUpperCase();
      const room = targetRoomId
        ? this.rooms.get(targetRoomId)
        : Array.from(this.rooms.values()).find((r) => r.inviteCode === targetCode);

      if (!room) {
        if (targetCode) {
          const matchingSave = Array.from(this.onlineSaves.values()).find(
            (s) => s.inviteCode === targetCode
          );
          if (matchingSave) {
            const access = validateAccessForSavedRoom(matchingSave, client.id);
            if (!access.allowed) {
              this.sendJson(ws, { type: 'error', message: access.error });
              return;
            }
            this.sendJson(ws, {
              type: 'error',
              message:
                'This saved session is not staged yet. Open it from Continue Game -> Online Co-op Saves.',
            });
            return;
          }
        }
        this.sendJson(ws, {
          type: 'error',
          message: targetCode
            ? `No active party matches invite code "${targetCode}".`
            : 'Party no longer exists.',
        });
        return;
      }

      let assignedSlot = room.players.length;
      if (room.savedSessionId) {
        const linkedSave = this.onlineSaves.get(room.savedSessionId);
        if (!linkedSave) {
          this.sendJson(ws, { type: 'error', message: 'Linked saved session no longer exists.' });
          return;
        }
        const access = validateAccessForSavedRoom(linkedSave, client.id);
        if (!access.allowed || !access.crewMember) {
          this.sendJson(ws, { type: 'error', message: access.error ?? 'Access denied.' });
          return;
        }
        assignedSlot = access.crewMember.slotIndex;
      }

      const existingMember = room.players.find((p) => p.id === client.id);
      if (!existingMember) {
        if (room.status !== 'waiting') {
          if (room.savedSessionId) {
            if (client.roomId && client.roomId !== room.id) {
              this.removeMemberFromRoom(client.id);
            }
            room.players.push({
              id: client.id,
              username: client.username,
              slotIndex: assignedSlot,
              ready: true,
              connected: true,
            });
            if (room.originalOwnerId === client.id) {
              room.hostId = client.id;
            }
            client.roomId = room.id;
            await this.persistState();
            this.broadcastLobbyState();
            this.sendJson(ws, {
              type: 'match_rejoin',
              room: serializeRoom(room, this.onlineSaves, this.clients),
              localSlotIndex: assignedSlot,
              latestMatchState: room.latestMatchState,
            });
            return;
          }
          this.sendJson(ws, { type: 'error', message: 'Party match already in progress.' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          this.sendJson(ws, { type: 'error', message: 'Party is full (4/4).' });
          return;
        }
        if (client.roomId && client.roomId !== room.id) {
          this.removeMemberFromRoom(client.id);
        }
        room.players.push({
          id: client.id,
          username: client.username,
          slotIndex: room.savedSessionId ? assignedSlot : room.players.length,
          ready: false,
          connected: true,
        });
        if (room.originalOwnerId === client.id) {
          room.hostId = client.id;
        }
      } else {
        existingMember.connected = true;
        existingMember.username = client.username;
        if (room.originalOwnerId === client.id) {
          room.hostId = client.id;
        }
      }
      client.roomId = room.id;
      await this.persistState();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'leave_room') {
      this.removeMemberFromRoom(client.id);
      await this.persistState();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'transfer_host') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.hostId !== client.id) return;
      const targetId = String(msg.targetId || '');
      const nextHost = room.players.find((p) => p.id === targetId && p.connected);
      if (!nextHost || nextHost.id === room.hostId) return;
      room.hostId = nextHost.id;
      nextHost.ready = false;
      await this.persistState();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'kick_player') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.hostId !== client.id) return;
      const targetId = String(msg.targetId || '');
      if (!targetId || targetId === client.id) return;

      if (room.savedSessionId) {
        const linkedSave = this.onlineSaves.get(room.savedSessionId);
        if (linkedSave && linkedSave.ownerClientId === client.id) {
          const crewEntry = linkedSave.allowedCrew.find((c) => c.clientId === targetId);
          if (crewEntry) {
            crewEntry.kicked = true;
            linkedSave.updatedAt = Date.now();
            await this.persistState();
            this.broadcastSavedSessions();
          }
        }
      }

      const targetWs = this.clientToWs.get(targetId);
      if (targetWs) {
        this.removeMemberFromRoom(targetId);
        await this.persistState();
        this.sendJson(targetWs, {
          type: 'kicked',
          roomName: room.name,
        });
        this.broadcastLobbyState();
      }
      return;
    }

    if (type === 'invite_player') {
      if (!client.roomId) {
        this.sendJson(ws, { type: 'error', message: 'Create or join a party before inviting players.' });
        return;
      }
      const room = this.rooms.get(client.roomId);
      if (!room) return;
      const targetId = String(msg.targetId || '');
      const targetRecord = this.clients.get(targetId);
      if (!targetRecord || !targetRecord.connected) {
        this.sendJson(ws, { type: 'error', message: 'Player is no longer online.' });
        return;
      }
      if (room.savedSessionId) {
        const linkedSave = this.onlineSaves.get(room.savedSessionId);
        if (linkedSave) {
          const access = validateAccessForSavedRoom(linkedSave, targetId);
          if (!access.allowed) {
            this.sendJson(ws, {
              type: 'error',
              message: 'Only non-kicked crew from this saved mission can be invited.',
            });
            return;
          }
        }
      }
      const targetWs = this.clientToWs.get(targetId);
      if (targetWs) {
        this.sendJson(targetWs, {
          type: 'invite',
          fromUsername: client.username,
          roomId: room.id,
          inviteCode: room.inviteCode,
          roomName: room.name,
          timestamp: Date.now(),
        });
      }
      return;
    }

    if (type === 'toggle_ready') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.status !== 'waiting') return;
      const member = room.players.find((p) => p.id === client.id);
      if (!member) return;
      member.ready = !member.ready;
      this.broadcastLobbyState();
      return;
    }

    if (type === 'start_match') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.hostId !== client.id || room.status !== 'waiting') return;

      const unready = room.players.filter((p) => !p.ready || !p.connected);
      if (room.players.length < 1 || unready.length > 0) {
        const names = unready.map((p) => p.username).join(', ');
        this.sendJson(ws, {
          type: 'error',
          message: `Every party member (including Party Owner) must be READY before launching. Waiting for: ${names}.`,
        });
        return;
      }

      const linkedSave = room.savedSessionId ? this.onlineSaves.get(room.savedSessionId) : undefined;
      room.status = 'playing';

      if (linkedSave) {
        room.latestMatchState = linkedSave.matchState;
        room.players.forEach((p) => {
          p.ready = true;
        });
      } else {
        room.latestMatchState = null;
        room.players.forEach((p, idx) => {
          p.slotIndex = idx;
          p.ready = true;
        });
      }

      await this.persistState();
      const roomDto = serializeRoom(room, this.onlineSaves, this.clients);
      for (const member of room.players) {
        const target = this.clients.get(member.id);
        if (target) {
          const targetWs = this.clientToWs.get(member.id);
          if (targetWs) {
            this.sendJson(targetWs, {
              type: 'match_started',
              room: roomDto,
              localSlotIndex: member.slotIndex,
              initialState: linkedSave ? linkedSave.matchState : null,
            });
          }
        }
      }
      this.broadcastLobbyState();
      return;
    }

    if (type === 'return_room_to_lobby') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.hostId !== client.id) return;
      room.status = 'waiting';
      room.latestMatchState = null;
      room.players.forEach((p) => {
        p.ready = false;
      });
      await this.persistState();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'save_online_session') {
      if (!client.roomId) {
        this.sendJson(ws, { type: 'error', message: 'No active online party to save.' });
        return;
      }
      const room = this.rooms.get(client.roomId);
      if (!room || room.status !== 'playing') {
        this.sendJson(ws, { type: 'error', message: 'Online mission can only be saved during an active match.' });
        return;
      }
      if (room.hostId !== client.id && room.originalOwnerId !== client.id) {
        this.sendJson(ws, { type: 'error', message: 'Only the host or session owner can save online progress.' });
        return;
      }

      const rawMatch = msg.matchState as SavedMatchStateLike | undefined;
      if (!rawMatch || typeof rawMatch !== 'object' || !Array.isArray(rawMatch.players)) {
        this.sendJson(ws, { type: 'error', message: 'Invalid match snapshot received for save.' });
        return;
      }

      const existingSave = room.savedSessionId ? this.onlineSaves.get(room.savedSessionId) : undefined;
      const now = Date.now();
      const ownerId = existingSave ? existingSave.ownerClientId : (room.originalOwnerId ?? room.hostId);
      const ownerClient = this.clients.get(ownerId);
      const ownerMember = room.players.find((p) => p.id === ownerId);
      const ownerUsername =
        ownerMember?.username ?? ownerClient?.username ?? existingSave?.ownerUsername ?? client.username;

      const crewMap = new Map<string, SavedCrewMemberRecord>();
      if (existingSave) {
        for (const prev of existingSave.allowedCrew) {
          crewMap.set(prev.clientId, { ...prev });
        }
      }
      for (const p of room.players) {
        const client = this.clients.get(p.id);
        const prev = crewMap.get(p.id);
        crewMap.set(p.id, {
          clientId: p.id,
          username: p.username,
          slotIndex: p.slotIndex,
          kicked: prev?.kicked ?? false,
          planetGamesUserId: client?.planetGamesUserId ?? prev?.planetGamesUserId ?? null,
        });
      }

      const saveId = existingSave ? existingSave.saveId : makeSaveId();
      const partyName = sanitizeLabel(
        msg.partyName,
        existingSave?.partyName ?? room.name,
        28
      );

      const nextRecord: OnlineSavedSessionRecord = {
        saveId,
        partyName,
        inviteCode: existingSave?.inviteCode ?? room.inviteCode,
        ownerClientId: ownerId,
        ownerUsername,
        allowedCrew: Array.from(crewMap.values()).sort((a, b) => a.slotIndex - b.slotIndex),
        matchState: rawMatch,
        savedAt: existingSave?.savedAt ?? now,
        updatedAt: now,
      };

      this.onlineSaves.set(saveId, nextRecord);
      room.savedSessionId = saveId;
      room.originalOwnerId = ownerId;
      room.latestMatchState = rawMatch;

      if (!(await this.persistState())) {
        this.sendJson(ws, { type: 'error', message: 'Failed to persist online session.' });
        return;
      }

      this.sendJson(ws, {
        type: 'saved_session_created',
        session: serializeSavedSessionForClient(nextRecord, client.id, this.rooms),
      });
      this.broadcastSavedSessions();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'open_saved_session') {
      const saveId = String(msg.saveId || '').trim();
      const save = this.onlineSaves.get(saveId);
      if (!save) {
        this.sendJson(ws, { type: 'error', message: 'Saved online session no longer exists.' });
        return;
      }

      const access = validateAccessForSavedRoom(save, client.id);
      if (!access.allowed || !access.crewMember) {
        this.sendJson(ws, { type: 'error', message: access.error ?? 'Access denied.' });
        return;
      }

      if (client.roomId) {
        const curRoom = this.rooms.get(client.roomId);
        if (curRoom && curRoom.savedSessionId !== save.saveId) {
          this.removeMemberFromRoom(client.id);
        }
      }

      let targetRoom = Array.from(this.rooms.values()).find((r) => r.savedSessionId === save.saveId);
      if (targetRoom) {
        const existing = targetRoom.players.find((p) => p.id === client.id);
        if (!existing) {
          targetRoom.players.push({
            id: client.id,
            username: client.username,
            slotIndex: access.crewMember.slotIndex,
            ready: targetRoom.status === 'playing',
            connected: true,
          });
        } else {
          existing.connected = true;
          existing.username = client.username;
        }
        if (save.ownerClientId === client.id) {
          targetRoom.hostId = client.id;
        }
        client.roomId = targetRoom.id;
        await this.persistState();
        this.broadcastLobbyState();
        this.broadcastSavedSessions();
        if (targetRoom.status === 'playing') {
          this.sendJson(ws, {
            type: 'match_rejoin',
            room: serializeRoom(targetRoom, this.onlineSaves),
            localSlotIndex: access.crewMember.slotIndex,
            latestMatchState: targetRoom.latestMatchState ?? save.matchState,
          });
        }
        return;
      }

      const roomId = makeRoomId();
      targetRoom = {
        id: roomId,
        inviteCode: save.inviteCode,
        name: save.partyName,
        hostId: client.id,
        originalOwnerId: save.ownerClientId,
        savedSessionId: save.saveId,
        status: 'waiting',
        maxPlayers: 4,
        createdAt: Date.now(),
        players: [
          {
            id: client.id,
            username: client.username,
            slotIndex: access.crewMember.slotIndex,
            ready: false,
            connected: true,
          },
        ],
        latestMatchState: save.matchState,
      };
      this.rooms.set(roomId, targetRoom);
      client.roomId = roomId;
      await this.persistState();
      this.broadcastLobbyState();
      this.broadcastSavedSessions();
      return;
    }

    if (type === 'kick_saved_member') {
      const saveId = String(msg.saveId || '').trim();
      const targetClientId = String(msg.targetClientId || '').trim();
      const save = this.onlineSaves.get(saveId);
      if (!save) return;
      if (save.ownerClientId !== client.id) {
        this.sendJson(ws, { type: 'error', message: 'Only the session owner can kick crew members.' });
        return;
      }
      if (!targetClientId || targetClientId === save.ownerClientId) return;

      const member = save.allowedCrew.find((c) => c.clientId === targetClientId);
      if (!member) return;
      member.kicked = true;
      save.updatedAt = Date.now();
      await this.persistState();

      const activeRoom = Array.from(this.rooms.values()).find((r) => r.savedSessionId === save.saveId);
      if (activeRoom) {
        const targetWs = this.clientToWs.get(targetClientId);
        if (targetWs) {
          this.removeMemberFromRoom(targetClientId);
          await this.persistState();
          this.sendJson(targetWs, {
            type: 'kicked',
            roomName: activeRoom.name,
          });
        }
      }
      this.broadcastSavedSessions();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'restore_saved_member') {
      const saveId = String(msg.saveId || '').trim();
      const targetClientId = String(msg.targetClientId || '').trim();
      const save = this.onlineSaves.get(saveId);
      if (!save) return;
      if (save.ownerClientId !== client.id) {
        this.sendJson(ws, { type: 'error', message: 'Only the session owner can restore crew members.' });
        return;
      }
      const member = save.allowedCrew.find((c) => c.clientId === targetClientId);
      if (!member) return;
      member.kicked = false;
      save.updatedAt = Date.now();
      await this.persistState();
      this.broadcastSavedSessions();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'delete_saved_session') {
      const saveId = String(msg.saveId || '').trim();
      const save = this.onlineSaves.get(saveId);
      if (!save) return;
      if (save.ownerClientId !== client.id) {
        this.sendJson(ws, { type: 'error', message: 'Only the session owner can delete this saved session.' });
        return;
      }
      this.onlineSaves.delete(saveId);
      for (const r of this.rooms.values()) {
        if (r.savedSessionId === saveId) {
          r.savedSessionId = null;
        }
      }
      await this.persistState();
      this.broadcastSavedSessions();
      this.broadcastLobbyState();
      return;
    }

    if (type === 'state_sync') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.hostId !== client.id) return;
      room.latestMatchState = msg.state ?? null;

      const packet = JSON.stringify({
        type: 'state_sync',
        state: msg.state,
      });
      for (const member of room.players) {
        if (member.id === client.id) continue;
        const targetWs = this.clientToWs.get(member.id);
        if (targetWs) {
          try {
            targetWs.send(packet);
          } catch {
            // ignore
          }
        }
      }
      return;
    }

    if (type === 'client_pose') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.status !== 'playing') return;
      const member = room.players.find((p) => p.id === client.id);
      if (!member) return;
      const host = this.clients.get(room.hostId);
      if (!host || host.id === client.id) return;

      const pose = (msg.pose && typeof msg.pose === 'object' ? msg.pose : {}) as Record<string, unknown>;
      const hostWs = this.clientToWs.get(room.hostId);
      if (hostWs) {
        this.sendJson(hostWs, {
          type: 'client_pose',
          pose: {
            ...pose,
            slotIndex: member.slotIndex,
            username: member.username,
          },
        });
      }
      return;
    }

    if (type === 'client_action') {
      if (!client.roomId) return;
      const room = this.rooms.get(client.roomId);
      if (!room || room.status !== 'playing') return;
      const member = room.players.find((p) => p.id === client.id);
      if (!member) return;
      const host = this.clients.get(room.hostId);
      if (!host || host.id === client.id) return;

      const action = (msg.action && typeof msg.action === 'object' ? msg.action : {}) as Record<string, unknown>;
      const hostWs = this.clientToWs.get(room.hostId);
      if (hostWs) {
        this.sendJson(hostWs, {
          type: 'client_action',
          action: {
            ...action,
            slotIndex: member.slotIndex,
          },
        });
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean): Promise<void> {
    const clientId = this.wsToClientId.get(ws);
    if (!clientId) return;
    const client = this.clients.get(clientId);
    if (!client) return;

    // Stale socket: a reconnect `hello` superseded this ws (clientToWs now
    // points at the new socket). Ignore so we don't mark the client
    // disconnected or delete the new socket's mapping.
    this.wsToClientId.delete(ws);
    if (this.clientToWs.get(clientId) !== ws) return;

    client.connected = false;

    if (client.roomId) {
      const room = this.rooms.get(client.roomId);
      const member = room?.players.find((p) => p.id === clientId);
      if (member) {
        member.connected = false;
        if (room && room.status === 'waiting') {
          member.ready = false;
        }
      }
    }

    this.clientToWs.delete(clientId);
    await this.persistState();
    this.broadcastLobbyState();

    if (client.disconnectTimer) clearTimeout(client.disconnectTimer);
    client.disconnectTimer = setTimeout(async () => {
      if (!client.connected) {
        this.removeMemberFromRoom(client.id);
        this.clients.delete(clientId);
        await this.persistState();
        this.broadcastLobbyState();
      }
    }, RECONNECT_GRACE_MS);
  }

  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    // handled by close
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  private sendSavedSessionsToClient(client: ClientRecord): void {
    const ws = this.clientToWs.get(client.id);
    if (!ws) return;
    const sessions = Array.from(this.onlineSaves.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((s) => serializeSavedSessionForClient(s, client.id, this.rooms))
      .filter((dto: any) => dto.callerRole !== 'none');

    this.sendJson(ws, {
      type: 'saved_sessions_list',
      sessions,
      corruptCount: this.savedSessionsCorruptCount,
    });
  }

  private broadcastSavedSessions(): void {
    for (const client of this.clients.values()) {
      const ws = this.clientToWs.get(client.id);
      if (ws) {
        this.sendSavedSessionsToClient(client);
      }
    }
  }

  private broadcastLobbyState(): void {
    const playersOnline = Array.from(this.clients.values())
      .filter((c) => c.connected || c.roomId !== null)
      .map((c) => {
        const room = c.roomId ? this.rooms.get(c.roomId) : null;
        const member = room ? room.players.find((p) => p.id === c.id) : null;
        return {
          id: c.id,
          username: c.username,
          slotIndex: member ? member.slotIndex : 0,
          ready: member ? member.ready : false,
          connected: c.connected,
          roomId: c.roomId,
          accountMode: c.accountMode ?? 'guest',
          planetGamesUserId: c.planetGamesUserId ?? null,
          pgUsernameKey: c.pgUsernameKey ?? null,
        };
      });

    const serializedRooms = Array.from(this.rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => serializeRoom(r, this.onlineSaves, this.clients));

    const packet = JSON.stringify({
      type: 'lobby_state',
      playersOnline,
      rooms: serializedRooms,
    });

    for (const client of this.clients.values()) {
      const ws = this.clientToWs.get(client.id);
      if (ws) {
        try {
          ws.send(packet);
        } catch {
          // ignore
        }
      }
    }
  }

  private removeMemberFromRoom(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client || !client.roomId) return;

    const room = this.rooms.get(client.roomId);
    client.roomId = null;
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === clientId);
    if (idx !== -1) {
      room.players.splice(idx, 1);
    }

    if (room.players.length === 0) {
      this.rooms.delete(room.id);
      return;
    }

    if (room.hostId === clientId) {
      const ownerPresent = room.originalOwnerId
        ? room.players.find((p) => p.id === room.originalOwnerId && p.connected)
        : null;
      const nextHost = ownerPresent ?? room.players.find((p) => p.connected) ?? room.players[0];
      room.hostId = nextHost.id;
      nextHost.ready = false;
    }

    if (room.status === 'waiting' && !room.savedSessionId) {
      room.players.forEach((p, i) => {
        p.slotIndex = i;
      });
    }
  }
}
