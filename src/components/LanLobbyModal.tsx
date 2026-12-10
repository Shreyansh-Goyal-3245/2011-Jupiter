import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LanLobbyState } from '../game/types';

interface LanLobbyModalProps {
  lobby: LanLobbyState;
  username: string;
  onUpdateUsername: (name: string) => void;
  onCreateRoom: (roomName: string) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onKickPlayer: (targetId: string) => void;
  onInvitePlayer: (targetId: string) => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
  onDismissInvite: () => void;
  onClearError: () => void;
  onClose: () => void;
}

export const LanLobbyModal: React.FC<LanLobbyModalProps> = ({
  lobby,
  username,
  onUpdateUsername,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onKickPlayer,
  onInvitePlayer,
  onToggleReady,
  onStartMatch,
  onDismissInvite,
  onClearError,
  onClose,
}) => {
  const [draftName, setDraftName] = useState(username);
  const [roomNameInput, setRoomNameInput] = useState(`${username}'s DECK`);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRooms = useMemo(() => {
    if (!normalizedQuery) return lobby.rooms;
    return lobby.rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(normalizedQuery) ||
        r.hostUsername.toLowerCase().includes(normalizedQuery)
    );
  }, [lobby.rooms, normalizedQuery]);

  const filteredPlayers = useMemo(() => {
    if (!normalizedQuery) return lobby.playersOnline;
    return lobby.playersOnline.filter((p) =>
      p.username.toLowerCase().includes(normalizedQuery)
    );
  }, [lobby.playersOnline, normalizedQuery]);

  const currentRoom = lobby.currentRoom;
  const isHost = Boolean(currentRoom && currentRoom.hostId === lobby.clientId);
  const selfInRoom = currentRoom?.players.find((p) => p.id === lobby.clientId) ?? null;

  const handleSaveUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim().slice(0, 18);
    if (!cleaned) return;
    onUpdateUsername(cleaned);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomNameInput.trim().slice(0, 26) || `${username}'s DECK`;
    onCreateRoom(cleaned);
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl bg-[#080c12] border border-slate-700 p-4 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[94vh] flex flex-col gap-3 overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            {lobby.connected ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
            <div>
              <div className="text-xs sm:text-sm font-bold tracking-[0.18em]">
                LOCAL NETWORK MULTIPLAYER // LAN LOBBY
              </div>
              <div className="text-[10px] tracking-wider">
                {lobby.connected ? (
                  <span className="text-emerald-400">
                    CONNECTED TO LAN RELAY · {lobby.playersOnline.length} ONLINE · {lobby.rooms.length} ROOMS
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {lobby.reconnecting ? 'RECONNECTING TO SERVER...' : 'CONNECTING TO LAN SERVER...'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
            aria-label="Close LAN Lobby"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* LAN Share URLs */}
        {lobby.lanUrls.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0c121b] border border-slate-800 px-3 py-2 text-[11px]">
            <span className="text-slate-400">JOIN FROM DEVICES ON SAME WI-FI / LAN:</span>
            <div className="flex flex-wrap gap-2">
              {lobby.lanUrls.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => void copyUrl(url)}
                  className="flex items-center gap-1.5 px-2 py-1 bg-[#111926] border border-slate-700 hover:border-sky-400 text-sky-300 cursor-pointer"
                >
                  <span>{url}</span>
                  {copiedUrl === url ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pending Room Invite Banner */}
        {lobby.pendingInvite && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-950/75 border border-sky-400 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <Send className="w-3.5 h-3.5 text-sky-300" />
              <span>
                INVITE FROM <strong className="text-white">{lobby.pendingInvite.fromUsername}</strong> TO{' '}
                <strong className="text-sky-200">{lobby.pendingInvite.roomName}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onJoinRoom(lobby.pendingInvite!.roomId)}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
              >
                ACCEPT
              </button>
              <button
                type="button"
                onClick={onDismissInvite}
                className="px-2.5 py-1 border border-slate-600 text-slate-300 hover:text-white text-[11px] cursor-pointer"
              >
                DISMISS
              </button>
            </div>
          </div>
        )}

        {/* Error Strip */}
        {lobby.error && (
          <div className="flex items-center justify-between gap-2 bg-red-950/75 border border-red-500/80 px-3 py-2 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
              <span>{lobby.error}</span>
            </div>
            <button
              type="button"
              onClick={onClearError}
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Top Identity + Search Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          <form onSubmit={handleSaveUsername} className="flex gap-1.5">
            <input
              type="text"
              value={draftName}
              maxLength={18}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Your Crew Username..."
              aria-label="Crew Username"
              className="flex-1 bg-[#0c121b] border border-slate-700 focus:border-sky-400 outline-none px-3 py-2 text-slate-100"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-[#131d2c] hover:bg-[#1a283d] border border-slate-600 text-sky-300 font-bold cursor-pointer"
            >
              SET NAME
            </button>
          </form>

          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rooms or online players..."
              aria-label="Search rooms or players"
              className="w-full bg-[#0c121b] border border-slate-700 focus:border-sky-400 outline-none pl-9 pr-3 py-2 text-slate-100"
            />
          </div>
        </div>

        {/* Main Columns: Rooms / Current Staging Room vs Online Players */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Left Column: Room Staging or Room Browser */}
          <div className="lg:col-span-7 bg-[#0c111a] border border-slate-800 p-3.5 flex flex-col gap-3">
            {currentRoom ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div>
                    <div className="text-[10px] text-sky-400 tracking-widest">STAGING AIRLOCK ROOM</div>
                    <div className="text-sm font-black text-white">{currentRoom.name}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-1 bg-[#121a28] border border-slate-700 text-slate-200 tabular-nums">
                      {currentRoom.players.length} / {currentRoom.maxPlayers} CREW
                    </span>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="flex items-center gap-1 px-2.5 py-1 bg-red-950/60 hover:bg-red-900/70 border border-red-800 text-red-200 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      LEAVE
                    </button>
                  </div>
                </div>

                {/* 4 Crew Slots */}
                <div className="space-y-1.5">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const member = currentRoom.players[slotIdx];
                    if (!member) {
                      return (
                        <div
                          key={slotIdx}
                          className="flex items-center justify-between px-3 py-2.5 bg-[#090d14] border border-dashed border-slate-800 text-slate-500"
                        >
                          <span>SLOT {slotIdx + 1} OPEN</span>
                          <span className="text-[10px]">INVITE OR SHARE LAN URL</span>
                        </div>
                      );
                    }
                    const memberIsHost = member.id === currentRoom.hostId;
                    const memberIsSelf = member.id === lobby.clientId;
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between px-3 py-2 bg-[#101724] border border-slate-700"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-slate-400 font-bold">P{slotIdx + 1}</span>
                          {memberIsHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          <span className="font-bold text-slate-100 truncate">
                            {member.username}
                            {memberIsSelf ? ' (YOU)' : ''}
                          </span>
                          {!member.connected && (
                            <span className="text-[10px] text-amber-400">RECONNECTING</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 border ${
                              memberIsHost || member.ready
                                ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                                : 'border-slate-700 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {memberIsHost ? 'HOST' : member.ready ? 'READY' : 'WAITING'}
                          </span>
                          {isHost && !memberIsSelf && (
                            <button
                              type="button"
                              onClick={() => onKickPlayer(member.id)}
                              className="px-2 py-0.5 border border-red-800/80 text-red-300 hover:bg-red-900/50 text-[10px] cursor-pointer"
                            >
                              KICK
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Room Action Bar */}
                <div className="flex gap-2.5 pt-2 mt-auto">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={onStartMatch}
                      className="w-full min-h-[44px] py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold tracking-[0.16em] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      LAUNCH CO-OP MATCH ({currentRoom.players.length}/4)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onToggleReady}
                      className={`w-full min-h-[44px] py-2.5 font-bold tracking-[0.16em] border cursor-pointer ${
                        selfInRoom?.ready
                          ? 'bg-emerald-700/40 border-emerald-400 text-emerald-200'
                          : 'bg-sky-600 hover:bg-sky-500 border-sky-400 text-white'
                      }`}
                    >
                      {selfInRoom?.ready ? 'READY — WAITING FOR HOST' : 'MARK READY'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handleCreateRoom} className="flex gap-2">
                  <input
                    type="text"
                    value={roomNameInput}
                    maxLength={26}
                    onChange={(e) => setRoomNameInput(e.target.value)}
                    placeholder="New Room Name..."
                    aria-label="New Room Name"
                    className="flex-1 bg-[#080c12] border border-slate-700 focus:border-sky-400 outline-none px-3 py-2 text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={!lobby.connected}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    CREATE ROOM
                  </button>
                </form>

                <div className="flex items-center justify-between text-[10px] tracking-widest text-slate-400 pt-1">
                  <span>ACTIVE SHIP ROOMS</span>
                  <span>{filteredRooms.length} FOUND</span>
                </div>

                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {filteredRooms.length === 0 ? (
                    <div className="border border-dashed border-slate-800 px-3 py-6 text-center text-slate-500">
                      NO ACTIVE ROOMS — CREATE ONE ABOVE TO HOST A CO-OP DECK
                    </div>
                  ) : (
                    filteredRooms.map((r) => {
                      const canJoin = r.status === 'waiting' && r.players.length < r.maxPlayers;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[#101622] border border-slate-700/85 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 truncate">{r.name}</div>
                            <div className="text-[10px] text-slate-400">
                              HOST: <span className="text-sky-300">{r.hostUsername}</span> ·{' '}
                              <span
                                className={
                                  r.status === 'waiting' ? 'text-emerald-400' : 'text-amber-300'
                                }
                              >
                                {r.status === 'waiting' ? 'WAITING' : 'IN MATCH'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 bg-[#090d14] border border-slate-700 tabular-nums text-[11px]">
                              {r.players.length}/{r.maxPlayers}
                            </span>
                            <button
                              type="button"
                              disabled={!canJoin}
                              onClick={() => onJoinRoom(r.id)}
                              className="px-3 py-1 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-[11px] cursor-pointer"
                            >
                              {r.status === 'playing'
                                ? 'IN MATCH'
                                : r.players.length >= r.maxPlayers
                                  ? 'FULL'
                                  : 'JOIN'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right Column: Online Players */}
          <div className="lg:col-span-5 bg-[#0c111a] border border-slate-800 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-bold tracking-wider text-slate-200">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                ONLINE NETWORK CREW
              </span>
              <span className="text-sky-400 tabular-nums">{filteredPlayers.length}</span>
            </div>

            <div className="space-y-1.5 max-h-[295px] overflow-y-auto pr-1">
              {filteredPlayers.length === 0 ? (
                <div className="text-center text-slate-500 py-6 border border-dashed border-slate-800">
                  NO MATCHING PLAYERS ONLINE
                </div>
              ) : (
                filteredPlayers.map((pl) => {
                  const isSelf = pl.id === lobby.clientId;
                  const sameRoom = Boolean(currentRoom && pl.roomId === currentRoom.id);
                  const canInvite =
                    Boolean(currentRoom && currentRoom.status === 'waiting') &&
                    !isSelf &&
                    !sameRoom &&
                    pl.connected;

                  return (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#101622] border border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate">
                          {pl.username}
                          {isSelf ? ' (YOU)' : ''}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {!pl.connected
                            ? 'RECONNECTING'
                            : pl.roomId
                              ? sameRoom
                                ? 'IN YOUR ROOM'
                                : 'IN A ROOM'
                              : 'IN LOBBY'}
                        </div>
                      </div>
                      {canInvite && (
                        <button
                          type="button"
                          onClick={() => onInvitePlayer(pl.id)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-sky-700/40 hover:bg-sky-600/60 border border-sky-400/70 text-sky-200 text-[10px] font-bold cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          INVITE
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
