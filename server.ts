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

interface RoomRecord {
  id: string;
  name: string;
  hostId: string;
  status: 'waiting' | 'playing';
  maxPlayers: number;
  createdAt: number;
  players: RoomMember[];
  latestMatchState: unknown | null;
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

const clients = new Map<string, ClientRecord>();
const rooms = new Map<string, RoomRecord>();

function sanitizeLabel(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-. ]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : fallback;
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
  return {
    id: room.id,
    name: room.name,
    hostId: room.hostId,
    hostUsername: host ? host.username : 'Unknown',
    status: room.status,
    maxPlayers: room.maxPlayers,
    createdAt: room.createdAt,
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

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed/broken pipes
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
    const nextHost = room.players.find((p) => p.connected) ?? room.players[0];
    room.hostId = nextHost.id;
    nextHost.ready = true;
  }

  if (room.status === 'waiting') {
    room.players.forEach((p, i) => {
      p.slotIndex = i;
    });
  }
}

function makeRoomId(): string {
  return `room_${Math.random().toString(36).slice(2, 8)}`;
}

async function startServer(): Promise<void> {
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
        const username = sanitizeLabel(msg.username, `CREW-${requestedId.slice(-3).toUpperCase()}`, 18);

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

      if (type === 'create_room') {
        if (client.roomId) {
          removeMemberFromRoom(client.id);
        }
        const roomName = sanitizeLabel(msg.roomName, `${client.username}'s DECK`, 26);
        const roomId = makeRoomId();
        const room: RoomRecord = {
          id: roomId,
          name: roomName,
          hostId: client.id,
          status: 'waiting',
          maxPlayers: 4,
          createdAt: Date.now(),
          players: [
            {
              id: client.id,
              username: client.username,
              slotIndex: 0,
              ready: true,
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
        const targetRoomId = String(msg.roomId || '');
        const room = rooms.get(targetRoomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Room no longer exists.' });
          return;
        }
        const existingMember = room.players.find((p) => p.id === client.id);
        if (!existingMember) {
          if (room.status !== 'waiting') {
            sendJson(ws, { type: 'error', message: 'Match already in progress.' });
            return;
          }
          if (room.players.length >= room.maxPlayers) {
            sendJson(ws, { type: 'error', message: 'Room is full (4/4).' });
            return;
          }
          if (client.roomId && client.roomId !== room.id) {
            removeMemberFromRoom(client.id);
          }
          room.players.push({
            id: client.id,
            username: client.username,
            slotIndex: room.players.length,
            ready: false,
            connected: true,
          });
        } else {
          existingMember.connected = true;
          existingMember.username = client.username;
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

      if (type === 'kick_player') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostId !== client.id) return;
        const targetId = String(msg.targetId || '');
        if (!targetId || targetId === client.id) return;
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
          sendJson(ws, { type: 'error', message: 'Create or join a room before inviting players.' });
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
        sendJson(targetClient.socket, {
          type: 'invite',
          fromUsername: client.username,
          roomId: room.id,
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
        if (!room || room.hostId !== client.id) return;

        room.status = 'playing';
        room.latestMatchState = null;
        room.players.forEach((p, idx) => {
          p.slotIndex = idx;
          p.ready = true;
        });

        const roomDto = serializeRoom(room);
        for (const member of room.players) {
          const target = clients.get(member.id);
          if (target) {
            sendJson(target.socket, {
              type: 'match_started',
              room: roomDto,
              localSlotIndex: member.slotIndex,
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
        if (member) member.connected = false;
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
