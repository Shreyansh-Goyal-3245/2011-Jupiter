import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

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
  socket: WebSocket | null;
  roomId: string | null;
  connected: boolean;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

const PORT = Number(process.env.PORT) || 3000;
const RECONNECT_GRACE_MS = 30_000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ONLINE_SAVES_PATH = path.resolve(__dirname, '.jupiter2011-online-saves.json');

const MISSION_TITLES = [
  'Fix Electrical Panel',
  'Restore Comms',
  'Repair Exit Seals',
];

const clients = new Map<string, ClientRecord>();
const rooms = new Map<string, RoomRecord>();
const onlineSaves = new Map<string, OnlineSavedSessionRecord>();
let savedSessionsCorruptCount = 0;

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

function loadOnlineSavesFromDisk(): void {
  onlineSaves.clear();
  savedSessionsCorruptCount = 0;
  if (!fs.existsSync(ONLINE_SAVES_PATH)) return;

  try {
    const rawText = fs.readFileSync(ONLINE_SAVES_PATH, 'utf-8');
    if (!rawText.trim()) return;
    const parsed = JSON.parse(rawText) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { sessions?: unknown[] }).sessions)
        ? (parsed as { sessions: unknown[] }).sessions
        : null;

    if (!list) {
      savedSessionsCorruptCount = 1;
      console.warn('[JUPITER 2011] Online saves file has invalid root format.');
      return;
    }

    for (const item of list) {
      if (isValidSavedSessionRecord(item)) {
        onlineSaves.set(item.saveId, item);
      } else {
        savedSessionsCorruptCount += 1;
      }
    }
    if (savedSessionsCorruptCount > 0) {
      console.warn(
        `[JUPITER 2011] Quarantined ${savedSessionsCorruptCount} malformed online save record(s).`
      );
    }
  } catch (err) {
    savedSessionsCorruptCount = 1;
    console.warn('[JUPITER 2011] Failed to parse online saves JSON:', (err as Error).message);
  }
}

function persistOnlineSavesToDisk(): boolean {
  const payload = JSON.stringify(
    {
      version: 1,
      sessions: Array.from(onlineSaves.values()).sort((a, b) => b.updatedAt - a.updatedAt),
    },
    null,
    2
  );
  const tmpPath = `${ONLINE_SAVES_PATH}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, ONLINE_SAVES_PATH);
    return true;
  } catch (err) {
    console.error('[JUPITER 2011] Failed to write online saves file:', err);
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    return false;
  }
}

function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const addrs = interfaces[name];
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  urls.push(`http://localhost:${port}`);
  return Array.from(new Set(urls));
}

function serializeRoom(room: RoomRecord) {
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
    players: room.players.map((p) => ({
      id: p.id,
      username: p.username,
      slotIndex: p.slotIndex,
      ready: p.ready,
      connected: p.connected,
      roomId: room.id,
    })),
  };
}

function serializeSavedSessionForClient(save: OnlineSavedSessionRecord, clientId: string) {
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

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed/broken pipes
  }
}

function sendSavedSessionsToClient(client: ClientRecord): void {
  if (!client.socket || client.socket.readyState !== WebSocket.OPEN) return;
  const sessions = Array.from(onlineSaves.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((s) => serializeSavedSessionForClient(s, client.id))
    .filter((dto) => dto.callerRole !== 'none');

  sendJson(client.socket, {
    type: 'saved_sessions_list',
    sessions,
    corruptCount: savedSessionsCorruptCount,
  });
}

function broadcastSavedSessions(): void {
  for (const client of clients.values()) {
    if (client.socket && client.socket.readyState === WebSocket.OPEN) {
      sendSavedSessionsToClient(client);
    }
  }
}

function broadcastLobbyState(): void {
  const playersOnline = Array.from(clients.values())
    .filter((c) => c.connected || c.roomId !== null)
    .map((c) => {
      const room = c.roomId ? rooms.get(c.roomId) : null;
      const member = room ? room.players.find((p) => p.id === c.id) : null;
      return {
        id: c.id,
        username: c.username,
        slotIndex: member ? member.slotIndex : 0,
        ready: member ? member.ready : false,
        connected: c.connected,
        roomId: c.roomId,
      };
    });

  const serializedRooms = Array.from(rooms.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((r) => serializeRoom(r));

  const packet = JSON.stringify({
    type: 'lobby_state',
    playersOnline,
    rooms: serializedRooms,
  });

  for (const client of clients.values()) {
    if (client.socket && client.socket.readyState === WebSocket.OPEN) {
      try {
        client.socket.send(packet);
      } catch {
        // ignore transient send error
      }
    }
  }
}

function removeMemberFromRoom(clientId: string): void {
  const client = clients.get(clientId);
  if (!client || !client.roomId) return;

  const room = rooms.get(client.roomId);
  client.roomId = null;
  if (!room) return;

  const idx = room.players.findIndex((p) => p.id === clientId);
  if (idx !== -1) {
    room.players.splice(idx, 1);
  }

  if (room.players.length === 0) {
    rooms.delete(room.id);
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

  // Only renumber waiting lobby slots for fresh non-saved rooms; saved sessions preserve fixed slots.
  if (room.status === 'waiting' && !room.savedSessionId) {
    room.players.forEach((p, i) => {
      p.slotIndex = i;
    });
  }
}

function makeRoomId(): string {
  return `party_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSaveId(): string {
  return `save_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const existsInRooms = Array.from(rooms.values()).some((r) => r.inviteCode === code);
    const existsInSaves = Array.from(onlineSaves.values()).some((s) => s.inviteCode === code);
    if (!existsInRooms && !existsInSaves) return code;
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

async function startServer(): Promise<void> {
  loadOnlineSavesFromDisk();

  const app = express();
  app.use(express.json());

  app.get('/api/lan-info', (_req, res) => {
    res.json({
      port: PORT,
      urls: getLanUrls(PORT),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: Array.from(clients.values()).filter((c) => c.connected).length,
      activeRooms: rooms.size,
      savedSessions: onlineSaves.size,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/ws')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  const socketToClientId = new WeakMap<WebSocket, string>();
  const aliveSockets = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf-8')) as Record<string, unknown>;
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

        let record = clients.get(requestedId);
        if (record) {
          if (record.disconnectTimer) {
            clearTimeout(record.disconnectTimer);
            record.disconnectTimer = null;
          }
          if (record.socket && record.socket !== ws && record.socket.readyState === WebSocket.OPEN) {
            try {
              record.socket.close();
            } catch {
              // ignore old socket close failure
            }
          }
          record.socket = ws;
          record.username = username;
          record.connected = true;
        } else {
          record = {
            id: requestedId,
            username,
            socket: ws,
            roomId: null,
            connected: true,
            disconnectTimer: null,
          };
          clients.set(requestedId, record);
        }

        socketToClientId.set(ws, record.id);

        if (record.roomId) {
          const room = rooms.get(record.roomId);
          if (room) {
            const member = room.players.find((p) => p.id === record!.id);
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

        sendJson(ws, {
          type: 'welcome',
          clientId: record.id,
          username: record.username,
        });

        broadcastLobbyState();
        sendSavedSessionsToClient(record);

        if (record.roomId) {
          const room = rooms.get(record.roomId);
          if (room && room.status === 'playing') {
            const member = room.players.find((p) => p.id === record!.id);
            if (member) {
              sendJson(ws, {
                type: 'match_rejoin',
                room: serializeRoom(room),
                localSlotIndex: member.slotIndex,
                latestMatchState: room.latestMatchState,
              });
            }
          }
        }
        return;
      }

      const clientId = socketToClientId.get(ws);
      if (!clientId) return;
      const client = clients.get(clientId);
      if (!client) return;

      if (type === 'set_username') {
        const nextName = sanitizeLabel(msg.username, client.username, 18);
        client.username = nextName;
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const member = room?.players.find((p) => p.id === client.id);
          if (member) member.username = nextName;
        }
        broadcastLobbyState();
        return;
      }

      if (type === 'request_saved_sessions') {
        sendSavedSessionsToClient(client);
        return;
      }

      if (type === 'create_room') {
        if (client.roomId) {
          removeMemberFromRoom(client.id);
        }
        const roomName = sanitizeLabel(msg.roomName, `${client.username}'s PARTY`, 26);
        const roomId = makeRoomId();
        const inviteCode = makeInviteCode();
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
        rooms.set(roomId, room);
        client.roomId = roomId;
        broadcastLobbyState();
        return;
      }

      if (type === 'join_room') {
        const targetRoomId = String(msg.roomId || '').trim();
        const targetCode = String(msg.inviteCode || '')
          .trim()
          .toUpperCase();
        const room = targetRoomId
          ? rooms.get(targetRoomId)
          : Array.from(rooms.values()).find((r) => r.inviteCode === targetCode);

        if (!room) {
          // Check if invite code belongs to an unopened saved session the caller is authorized for
          if (targetCode) {
            const matchingSave = Array.from(onlineSaves.values()).find(
              (s) => s.inviteCode === targetCode
            );
            if (matchingSave) {
              const access = validateAccessForSavedRoom(matchingSave, client.id);
              if (!access.allowed) {
                sendJson(ws, { type: 'error', message: access.error });
                return;
              }
              sendJson(ws, {
                type: 'error',
                message:
                  'This saved session is not staged yet. Open it from Continue Game -> Online Co-op Saves.',
              });
              return;
            }
          }
          sendJson(ws, {
            type: 'error',
            message: targetCode
              ? `No active party matches invite code "${targetCode}".`
              : 'Party no longer exists.',
          });
          return;
        }

        let assignedSlot = room.players.length;
        if (room.savedSessionId) {
          const linkedSave = onlineSaves.get(room.savedSessionId);
          if (!linkedSave) {
            sendJson(ws, { type: 'error', message: 'Linked saved session no longer exists.' });
            return;
          }
          const access = validateAccessForSavedRoom(linkedSave, client.id);
          if (!access.allowed || !access.crewMember) {
            sendJson(ws, { type: 'error', message: access.error ?? 'Access denied.' });
            return;
          }
          assignedSlot = access.crewMember.slotIndex;
        }

        const existingMember = room.players.find((p) => p.id === client.id);
        if (!existingMember) {
          if (room.status !== 'waiting') {
            // Allow an authorized returning crew member to hot-join an active resumed saved match
            if (room.savedSessionId) {
              if (client.roomId && client.roomId !== room.id) {
                removeMemberFromRoom(client.id);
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
              broadcastLobbyState();
              sendJson(ws, {
                type: 'match_rejoin',
                room: serializeRoom(room),
                localSlotIndex: assignedSlot,
                latestMatchState: room.latestMatchState,
              });
              return;
            }
            sendJson(ws, { type: 'error', message: 'Party match already in progress.' });
            return;
          }
          if (room.players.length >= room.maxPlayers) {
            sendJson(ws, { type: 'error', message: 'Party is full (4/4).' });
            return;
          }
          if (client.roomId && client.roomId !== room.id) {
            removeMemberFromRoom(client.id);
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
        broadcastLobbyState();
        return;
      }

      if (type === 'leave_room') {
        removeMemberFromRoom(client.id);
        broadcastLobbyState();
        return;
      }

      if (type === 'transfer_host') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;
        const targetId = String(msg.targetId || '');
        const nextHost = room.players.find((p) => p.id === targetId && p.connected);
        if (!nextHost || nextHost.id === room.hostId) return;
        room.hostId = nextHost.id;
        nextHost.ready = false;
        broadcastLobbyState();
        return;
      }

      if (type === 'kick_player') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;
        const targetId = String(msg.targetId || '');
        if (!targetId || targetId === client.id) return;

        if (room.savedSessionId) {
          const linkedSave = onlineSaves.get(room.savedSessionId);
          if (linkedSave && linkedSave.ownerClientId === client.id) {
            const crewEntry = linkedSave.allowedCrew.find((c) => c.clientId === targetId);
            if (crewEntry) {
              crewEntry.kicked = true;
              linkedSave.updatedAt = Date.now();
              persistOnlineSavesToDisk();
              broadcastSavedSessions();
            }
          }
        }

        const targetClient = clients.get(targetId);
        if (targetClient && targetClient.roomId === room.id) {
          removeMemberFromRoom(targetId);
          sendJson(targetClient.socket, {
            type: 'kicked',
            roomName: room.name,
          });
          broadcastLobbyState();
        }
        return;
      }

      if (type === 'invite_player') {
        if (!client.roomId) {
          sendJson(ws, { type: 'error', message: 'Create or join a party before inviting players.' });
          return;
        }
        const room = rooms.get(client.roomId);
        if (!room) return;
        const targetId = String(msg.targetId || '');
        const targetClient = clients.get(targetId);
        if (!targetClient || !targetClient.connected) {
          sendJson(ws, { type: 'error', message: 'Player is no longer online.' });
          return;
        }
        if (room.savedSessionId) {
          const linkedSave = onlineSaves.get(room.savedSessionId);
          if (linkedSave) {
            const access = validateAccessForSavedRoom(linkedSave, targetId);
            if (!access.allowed) {
              sendJson(ws, {
                type: 'error',
                message: 'Only non-kicked crew from this saved mission can be invited.',
              });
              return;
            }
          }
        }
        sendJson(targetClient.socket, {
          type: 'invite',
          fromUsername: client.username,
          roomId: room.id,
          inviteCode: room.inviteCode,
          roomName: room.name,
          timestamp: Date.now(),
        });
        return;
      }

      if (type === 'toggle_ready') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.status !== 'waiting') return;
        const member = room.players.find((p) => p.id === client.id);
        if (!member) return;
        member.ready = !member.ready;
        broadcastLobbyState();
        return;
      }

      if (type === 'start_match') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id || room.status !== 'waiting') return;

        const unready = room.players.filter((p) => !p.ready || !p.connected);
        if (room.players.length < 1 || unready.length > 0) {
          const names = unready.map((p) => p.username).join(', ');
          sendJson(ws, {
            type: 'error',
            message: `Every party member (including Party Owner) must be READY before launching. Waiting for: ${names}.`,
          });
          return;
        }

        const linkedSave = room.savedSessionId ? onlineSaves.get(room.savedSessionId) : undefined;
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

        const roomDto = serializeRoom(room);
        for (const member of room.players) {
          const target = clients.get(member.id);
          if (target) {
            sendJson(target.socket, {
              type: 'match_started',
              room: roomDto,
              localSlotIndex: member.slotIndex,
              initialState: linkedSave ? linkedSave.matchState : null,
            });
          }
        }
        broadcastLobbyState();
        return;
      }

      if (type === 'return_room_to_lobby') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;
        room.status = 'waiting';
        room.latestMatchState = null;
        room.players.forEach((p) => {
          p.ready = false;
        });
        broadcastLobbyState();
        return;
      }

      if (type === 'save_online_session') {
        if (!client.roomId) {
          sendJson(ws, { type: 'error', message: 'No active online party to save.' });
          return;
        }
        const room = rooms.get(client.roomId);
        if (!room || room.status !== 'playing') {
          sendJson(ws, { type: 'error', message: 'Online mission can only be saved during an active match.' });
          return;
        }
        if (room.hostId !== client.id && room.originalOwnerId !== client.id) {
          sendJson(ws, { type: 'error', message: 'Only the host or session owner can save online progress.' });
          return;
        }

        const rawMatch = msg.matchState as SavedMatchStateLike | undefined;
        if (!rawMatch || typeof rawMatch !== 'object' || !Array.isArray(rawMatch.players)) {
          sendJson(ws, { type: 'error', message: 'Invalid match snapshot received for save.' });
          return;
        }

        const existingSave = room.savedSessionId ? onlineSaves.get(room.savedSessionId) : undefined;
        const now = Date.now();
        const ownerId = existingSave ? existingSave.ownerClientId : (room.originalOwnerId ?? room.hostId);
        const ownerClient = clients.get(ownerId);
        const ownerMember = room.players.find((p) => p.id === ownerId);
        const ownerUsername =
          ownerMember?.username ?? ownerClient?.username ?? existingSave?.ownerUsername ?? client.username;

        // Merge live room members with any dormant crew from an already-linked save
        const crewMap = new Map<string, SavedCrewMemberRecord>();
        if (existingSave) {
          for (const prev of existingSave.allowedCrew) {
            crewMap.set(prev.clientId, { ...prev });
          }
        }
        for (const p of room.players) {
          const prev = crewMap.get(p.id);
          crewMap.set(p.id, {
            clientId: p.id,
            username: p.username,
            slotIndex: p.slotIndex,
            kicked: prev?.kicked ?? false,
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

        onlineSaves.set(saveId, nextRecord);
        room.savedSessionId = saveId;
        room.originalOwnerId = ownerId;
        room.latestMatchState = rawMatch;

        if (!persistOnlineSavesToDisk()) {
          sendJson(ws, { type: 'error', message: 'Failed to persist online session to disk.' });
          return;
        }

        sendJson(ws, {
          type: 'saved_session_created',
          session: serializeSavedSessionForClient(nextRecord, client.id),
        });
        broadcastSavedSessions();
        broadcastLobbyState();
        return;
      }

      if (type === 'open_saved_session') {
        const saveId = String(msg.saveId || '').trim();
        const save = onlineSaves.get(saveId);
        if (!save) {
          sendJson(ws, { type: 'error', message: 'Saved online session no longer exists.' });
          return;
        }

        const access = validateAccessForSavedRoom(save, client.id);
        if (!access.allowed || !access.crewMember) {
          sendJson(ws, { type: 'error', message: access.error ?? 'Access denied.' });
          return;
        }

        if (client.roomId) {
          const curRoom = rooms.get(client.roomId);
          if (curRoom && curRoom.savedSessionId !== save.saveId) {
            removeMemberFromRoom(client.id);
          }
        }

        let targetRoom = Array.from(rooms.values()).find((r) => r.savedSessionId === save.saveId);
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
          broadcastLobbyState();
          broadcastSavedSessions();
          if (targetRoom.status === 'playing') {
            sendJson(ws, {
              type: 'match_rejoin',
              room: serializeRoom(targetRoom),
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
        rooms.set(roomId, targetRoom);
        client.roomId = roomId;
        broadcastLobbyState();
        broadcastSavedSessions();
        return;
      }

      if (type === 'kick_saved_member') {
        const saveId = String(msg.saveId || '').trim();
        const targetClientId = String(msg.targetClientId || '').trim();
        const save = onlineSaves.get(saveId);
        if (!save) return;
        if (save.ownerClientId !== client.id) {
          sendJson(ws, { type: 'error', message: 'Only the session owner can kick crew members.' });
          return;
        }
        if (!targetClientId || targetClientId === save.ownerClientId) return;

        const member = save.allowedCrew.find((c) => c.clientId === targetClientId);
        if (!member) return;
        member.kicked = true;
        save.updatedAt = Date.now();
        persistOnlineSavesToDisk();

        const activeRoom = Array.from(rooms.values()).find((r) => r.savedSessionId === save.saveId);
        if (activeRoom) {
          const targetClient = clients.get(targetClientId);
          if (targetClient && targetClient.roomId === activeRoom.id) {
            removeMemberFromRoom(targetClientId);
            sendJson(targetClient.socket, {
              type: 'kicked',
              roomName: activeRoom.name,
            });
          }
        }
        broadcastSavedSessions();
        broadcastLobbyState();
        return;
      }

      if (type === 'restore_saved_member') {
        const saveId = String(msg.saveId || '').trim();
        const targetClientId = String(msg.targetClientId || '').trim();
        const save = onlineSaves.get(saveId);
        if (!save) return;
        if (save.ownerClientId !== client.id) {
          sendJson(ws, { type: 'error', message: 'Only the session owner can restore crew members.' });
          return;
        }
        const member = save.allowedCrew.find((c) => c.clientId === targetClientId);
        if (!member) return;
        member.kicked = false;
        save.updatedAt = Date.now();
        persistOnlineSavesToDisk();
        broadcastSavedSessions();
        broadcastLobbyState();
        return;
      }

      if (type === 'delete_saved_session') {
        const saveId = String(msg.saveId || '').trim();
        const save = onlineSaves.get(saveId);
        if (!save) return;
        if (save.ownerClientId !== client.id) {
          sendJson(ws, { type: 'error', message: 'Only the session owner can delete this saved session.' });
          return;
        }
        onlineSaves.delete(saveId);
        persistOnlineSavesToDisk();
        for (const r of rooms.values()) {
          if (r.savedSessionId === saveId) {
            r.savedSessionId = null;
          }
        }
        broadcastSavedSessions();
        broadcastLobbyState();
        return;
      }

      if (type === 'state_sync') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;
        room.latestMatchState = msg.state ?? null;

        const packet = JSON.stringify({
          type: 'state_sync',
          state: msg.state,
        });
        for (const member of room.players) {
          if (member.id === client.id) continue;
          const target = clients.get(member.id);
          if (target?.socket && target.socket.readyState === WebSocket.OPEN) {
            try {
              target.socket.send(packet);
            } catch {
              // ignore transient send error
            }
          }
        }
        return;
      }

      if (type === 'client_pose') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.status !== 'playing') return;
        const member = room.players.find((p) => p.id === client.id);
        if (!member) return;
        const host = clients.get(room.hostId);
        if (!host || host.id === client.id) return;

        const pose = (msg.pose && typeof msg.pose === 'object' ? msg.pose : {}) as Record<string, unknown>;
        sendJson(host.socket, {
          type: 'client_pose',
          pose: {
            ...pose,
            slotIndex: member.slotIndex,
            username: member.username,
          },
        });
        return;
      }

      if (type === 'client_action') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.status !== 'playing') return;
        const member = room.players.find((p) => p.id === client.id);
        if (!member) return;
        const host = clients.get(room.hostId);
        if (!host || host.id === client.id) return;

        const action = (msg.action && typeof msg.action === 'object' ? msg.action : {}) as Record<string, unknown>;
        sendJson(host.socket, {
          type: 'client_action',
          action: {
            ...action,
            slotIndex: member.slotIndex,
          },
        });
      }
    });

    ws.on('close', () => {
      const clientId = socketToClientId.get(ws);
      if (!clientId) return;
      const client = clients.get(clientId);
      if (!client || client.socket !== ws) return;

      client.connected = false;
      client.socket = null;

      if (client.roomId) {
        const room = rooms.get(client.roomId);
        const member = room?.players.find((p) => p.id === clientId);
        if (member) {
          member.connected = false;
          if (room && room.status === 'waiting') {
            member.ready = false;
          }
        }
      }

      broadcastLobbyState();

      if (client.disconnectTimer) clearTimeout(client.disconnectTimer);
      client.disconnectTimer = setTimeout(() => {
        if (!client.connected) {
          removeMemberFromRoom(client.id);
          clients.delete(client.id);
          broadcastLobbyState();
        }
      }, RECONNECT_GRACE_MS);
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveSockets.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveSockets.set(ws, false);
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }
  }, 15_000);
  heartbeat.unref();

  server.listen(PORT, '0.0.0.0', () => {
    const urls = getLanUrls(PORT);
    console.log(`[JUPITER 2011] Server listening on port ${PORT} (${urls.join(' | ')})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JUPITER 2011 server:', err);
  process.exit(1);
});
