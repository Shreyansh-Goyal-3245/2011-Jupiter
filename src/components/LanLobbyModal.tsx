import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LanLobbyState, MenuNavEvent } from '../game/types';
import { ControllerTextPad } from './ControllerTextPad';

interface LanLobbyModalProps {
  lobby: LanLobbyState;
  username: string;
  onUpdateUsername: (name: string) => void;
  onCreateRoom: (roomName: string) => void;
  onJoinRoom: (roomId: string) => void;
  onJoinByCode: (inviteCode: string) => void;
  onLeaveRoom: () => void;
  onKickPlayer: (targetId: string) => void;
  onTransferHost: (targetId: string) => void;
  onInvitePlayer: (targetId: string) => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
  onOpenSavedSession: (saveId: string) => void;
  onKickSavedMember: (saveId: string, targetClientId: string) => void;
  onRestoreSavedMember: (saveId: string, targetClientId: string) => void;
  onDismissInvite: () => void;
  onClearError: () => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

type EditingField = 'username' | 'search' | 'partyName' | 'inviteCode' | null;

export const LanLobbyModal: React.FC<LanLobbyModalProps> = ({
  lobby,
  username,
  onUpdateUsername,
  onCreateRoom,
  onJoinRoom,
  onJoinByCode,
  onLeaveRoom,
  onKickPlayer,
  onTransferHost,
  onInvitePlayer,
  onToggleReady,
  onStartMatch,
  onOpenSavedSession,
  onKickSavedMember,
  onRestoreSavedMember,
  onDismissInvite,
  onClearError,
  onClose,
  subscribeNav,
}) => {
  const [draftName, setDraftName] = useState(username);
  const [partyNameInput, setPartyNameInput] = useState(`${username}'s PARTY`);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [navFocusKey, setNavFocusKey] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<EditingField>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRooms = useMemo(() => {
    if (!normalizedQuery) return lobby.rooms;
    return lobby.rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(normalizedQuery) ||
        r.hostUsername.toLowerCase().includes(normalizedQuery) ||
        r.inviteCode.toLowerCase().includes(normalizedQuery)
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
  const isSavedOwner = Boolean(
    currentRoom?.savedSessionId && currentRoom.originalOwnerId === lobby.clientId
  );
  const selfInRoom = currentRoom?.players.find((p) => p.id === lobby.clientId) ?? null;

  const unreadyMembers = useMemo(() => {
    if (!currentRoom) return [];
    return currentRoom.players.filter((p) => !p.ready || !p.connected);
  }, [currentRoom]);

  const allReady = Boolean(
    currentRoom &&
      currentRoom.players.length >= 1 &&
      unreadyMembers.length === 0
  );

  const handleSaveUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim().slice(0, 18);
    if (!cleaned) return;
    onUpdateUsername(cleaned);
  };

  const handleCreateParty = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = partyNameInput.trim().slice(0, 26) || `${username}'s PARTY`;
    onCreateRoom(cleaned);
  };

  const handleJoinCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inviteCodeInput.trim().toUpperCase();
    if (!clean) return;
    onJoinByCode(clean);
    setInviteCodeInput('');
  };

  useEffect(() => {
    if (!navFocusKey) return;
    const el = modalRef.current?.querySelector(`[data-lan-nav="${navFocusKey}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [navFocusKey]);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (editingField) return;
      if (ev === 'back' || ev === 'pause') {
        onClose();
        return;
      }

      const items = Array.from(
        modalRef.current?.querySelectorAll<HTMLElement>('[data-lan-nav]:not(:disabled)') ?? []
      );
      if (items.length === 0) return;

      const curIdx = navFocusKey
        ? items.findIndex((el) => el.dataset.lanNav === navFocusKey)
        : -1;

      if (ev === 'up' || ev === 'left') {
        const nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
        const nextKey = items[nextIdx]?.dataset.lanNav;
        if (nextKey) setNavFocusKey(nextKey);
      } else if (ev === 'down' || ev === 'right') {
        const nextIdx = curIdx < 0 || curIdx >= items.length - 1 ? 0 : curIdx + 1;
        const nextKey = items[nextIdx]?.dataset.lanNav;
        if (nextKey) setNavFocusKey(nextKey);
      } else if (ev === 'confirm') {
        const activeEl = curIdx >= 0 ? items[curIdx] : items[0];
        if (!activeEl) return;
        const key = activeEl.dataset.lanNav;
        if (key === 'username_input') {
          setEditingField('username');
        } else if (key === 'search_input') {
          setEditingField('search');
        } else if (key === 'party_name_input') {
          setEditingField('partyName');
        } else if (key === 'invite_code_input') {
          setEditingField('inviteCode');
        } else {
          activeEl.click();
        }
      }
    });
  }, [subscribeNav, onClose, navFocusKey, editingField]);

  const lnavCls = (key: string) =>
    navFocusKey === key ? 'ring-2 ring-white outline-none' : '';

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable in restricted contexts
    }
  };

  const primaryShareOrigin =
    lobby.lanUrls[0] || (typeof window !== 'undefined' ? window.location.origin : '');
  const partyJoinLink =
    currentRoom && primaryShareOrigin
      ? `${primaryShareOrigin}/?party=${currentRoom.inviteCode}`
      : '';

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-2.5 sm:p-5 safe-pad">
      <div
        ref={modalRef}
        className="w-full max-w-4xl bg-[#080c12] border border-slate-700 p-3.5 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] flex flex-col gap-3 overflow-y-auto"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            {lobby.connected ? (
              <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <div>
              <div className="text-xs sm:text-sm font-bold tracking-[0.16em]">
                ONLINE / LOCAL NETWORK CO-OP PARTIES
              </div>
              <div className="text-[10px] tracking-wider">
                {lobby.connected ? (
                  <span className="text-emerald-400">
                    CONNECTED · {lobby.playersOnline.length} CREW ONLINE · {lobby.rooms.length} PARTIES
                  </span>
                ) : (
                  <span className="text-amber-300">
                    {lobby.reconnecting ? 'RECONNECTING TO PARTY SERVER...' : 'CONNECTING TO PARTY SERVER...'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-lan-nav="close_lobby"
            onMouseEnter={() => setNavFocusKey('close_lobby')}
            onClick={onClose}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer ${lnavCls('close_lobby')}`}
            aria-label="Close Party Lobby"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Network Join URLs */}
        {lobby.lanUrls.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0c121b] border border-slate-800 px-3 py-2 text-[11px]">
            <span className="text-slate-400">LOCAL WI-FI / LAN ADDRESSES:</span>
            <div className="flex flex-wrap gap-2">
              {lobby.lanUrls.map((url) => {
                const urlKey = `lan_url_${url}`;
                return (
                  <button
                    key={url}
                    type="button"
                    data-lan-nav={urlKey}
                    onMouseEnter={() => setNavFocusKey(urlKey)}
                    onClick={() => void copyText(url, url)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] bg-[#111926] border border-slate-700 hover:border-sky-400 text-sky-300 cursor-pointer ${lnavCls(urlKey)}`}
                  >
                    <span>{url}</span>
                    {copiedKey === url ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Pending Party Invite Banner */}
        {lobby.pendingInvite && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-950/80 border border-sky-400 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <Send className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>
                PARTY INVITE FROM{' '}
                <strong className="text-white">{lobby.pendingInvite.fromUsername}</strong> TO{' '}
                <strong className="text-sky-200">{lobby.pendingInvite.roomName}</strong>{' '}
                {lobby.pendingInvite.inviteCode && (
                  <span className="text-amber-300">[{lobby.pendingInvite.inviteCode}]</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-lan-nav="accept_invite"
                onMouseEnter={() => setNavFocusKey('accept_invite')}
                onClick={() => onJoinRoom(lobby.pendingInvite!.roomId)}
                className={`px-3 min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer ${lnavCls('accept_invite')}`}
              >
                JOIN PARTY
              </button>
              <button
                type="button"
                data-lan-nav="dismiss_invite"
                onMouseEnter={() => setNavFocusKey('dismiss_invite')}
                onClick={onDismissInvite}
                className={`px-2.5 min-h-[36px] border border-slate-600 text-slate-300 hover:text-white text-[11px] cursor-pointer ${lnavCls('dismiss_invite')}`}
              >
                DISMISS
              </button>
            </div>
          </div>
        )}

        {/* Error Strip */}
        {lobby.error && (
          <div className="flex items-center justify-between gap-2 bg-red-950/80 border border-red-500/80 px-3 py-2 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
              <span>{lobby.error}</span>
            </div>
            <button
              type="button"
              data-lan-nav="dismiss_error"
              onMouseEnter={() => setNavFocusKey('dismiss_error')}
              onClick={onClearError}
              className={`min-w-[32px] min-h-[32px] flex items-center justify-center text-red-300 hover:text-white cursor-pointer ${lnavCls('dismiss_error')}`}
              aria-label="Dismiss error"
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
              data-lan-nav="username_input"
              onMouseEnter={() => setNavFocusKey('username_input')}
              value={draftName}
              maxLength={18}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Your Crew Username..."
              aria-label="Crew Username"
              className={`flex-1 min-h-[42px] bg-[#0c121b] border border-slate-700 focus:border-sky-400 outline-none px-3 py-2 text-slate-100 ${lnavCls('username_input')}`}
            />
            <button
              type="submit"
              data-lan-nav="set_name_btn"
              onMouseEnter={() => setNavFocusKey('set_name_btn')}
              className={`px-3 min-h-[42px] bg-[#131d2c] hover:bg-[#1a283d] border border-slate-600 text-sky-300 font-bold cursor-pointer ${lnavCls('set_name_btn')}`}
            >
              SET NAME
            </button>
          </form>

          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              data-lan-nav="search_input"
              onMouseEnter={() => setNavFocusKey('search_input')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search players by username or party code..."
              aria-label="Search players or parties"
              className={`w-full min-h-[42px] bg-[#0c121b] border border-slate-700 focus:border-sky-400 outline-none pl-9 pr-3 py-2 text-slate-100 ${lnavCls('search_input')}`}
            />
          </div>
        </div>

        {/* Main Columns: Party Browser / Party Staging vs Online Crew Discovery */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Left Column: Active Party Staging or Create/Join Browser */}
          <div className="lg:col-span-7 bg-[#0c111a] border border-slate-800 p-3.5 flex flex-col gap-3">
            {currentRoom ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div className="min-w-0">
                    <div className="text-[10px] text-sky-400 tracking-widest">
                      {currentRoom.savedSessionId
                        ? 'SAVED MISSION STAGING (SLOTS LOCKED TO CREW)'
                        : 'ACTIVE PARTY STAGING'}
                    </div>
                    <div className="text-sm font-black text-white truncate">{currentRoom.name}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-1 bg-[#121a28] border border-slate-700 text-slate-200 tabular-nums">
                      {currentRoom.players.length} / {currentRoom.maxPlayers} CREW
                    </span>
                    <button
                      type="button"
                      data-lan-nav="leave_room"
                      onMouseEnter={() => setNavFocusKey('leave_room')}
                      onClick={onLeaveRoom}
                      className={`flex items-center gap-1 px-2.5 min-h-[34px] bg-red-950/60 hover:bg-red-900/70 border border-red-800 text-red-200 cursor-pointer ${lnavCls('leave_room')}`}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      LEAVE
                    </button>
                  </div>
                </div>

                {/* Invite Code & Shareable Join Link */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090e16] border border-slate-800 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-[10px] text-slate-400">INVITE CODE:</span>
                    <span className="font-black tracking-[0.2em] text-amber-300 text-xs">
                      {currentRoom.inviteCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-lan-nav="copy_code"
                      onMouseEnter={() => setNavFocusKey('copy_code')}
                      onClick={() => void copyText('code', currentRoom.inviteCode)}
                      className={`flex items-center gap-1 px-2.5 min-h-[32px] bg-[#121a27] border border-slate-700 hover:border-amber-400 text-[10px] text-amber-200 cursor-pointer ${lnavCls('copy_code')}`}
                    >
                      {copiedKey === 'code' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      CODE
                    </button>
                    {partyJoinLink && (
                      <button
                        type="button"
                        data-lan-nav="copy_link"
                        onMouseEnter={() => setNavFocusKey('copy_link')}
                        onClick={() => void copyText('link', partyJoinLink)}
                        className={`flex items-center gap-1 px-2.5 min-h-[32px] bg-[#121a27] border border-slate-700 hover:border-sky-400 text-[10px] text-sky-200 cursor-pointer ${lnavCls('copy_link')}`}
                      >
                        {copiedKey === 'link' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Link2 className="w-3 h-3" />
                        )}
                        JOIN LINK
                      </button>
                    )}
                  </div>
                </div>

                {/* 4 Party Member Slots (slotIndex-preserving for saved sessions) */}
                <div className="space-y-1.5">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const member =
                      currentRoom.players.find((p) => p.slotIndex === slotIdx) ?? null;
                    const reservedCrew =
                      currentRoom.savedSessionId && currentRoom.allowedCrew
                        ? currentRoom.allowedCrew.find((c) => c.slotIndex === slotIdx) ?? null
                        : null;

                    if (!member && reservedCrew) {
                      const resKey = `res_crew_${slotIdx}`;
                      return (
                        <div
                          key={`reserved-${slotIdx}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#090d14] border border-slate-800 text-slate-400"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-slate-500">P{slotIdx + 1}</span>
                            <span className="font-bold text-slate-300 truncate">
                              {reservedCrew.username}
                            </span>
                            <span
                              className={`text-[10px] ${
                                reservedCrew.kicked ? 'text-red-400' : 'text-amber-300/90'
                              }`}
                            >
                              {reservedCrew.kicked
                                ? 'KICKED BY OWNER'
                                : 'NOT JOINED YET (SLOT PRESERVED)'}
                            </span>
                          </div>
                          {isSavedOwner &&
                            currentRoom.savedSessionId &&
                            reservedCrew.clientId !== currentRoom.originalOwnerId && (
                              <div>
                                {reservedCrew.kicked ? (
                                  <button
                                    type="button"
                                    data-lan-nav={resKey}
                                    onMouseEnter={() => setNavFocusKey(resKey)}
                                    onClick={() =>
                                      onRestoreSavedMember(
                                        currentRoom.savedSessionId!,
                                        reservedCrew.clientId
                                      )
                                    }
                                    className={`px-2 min-h-[28px] border border-emerald-700/80 text-emerald-300 hover:bg-emerald-900/50 text-[10px] cursor-pointer ${lnavCls(resKey)}`}
                                  >
                                    RESTORE
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    data-lan-nav={resKey}
                                    onMouseEnter={() => setNavFocusKey(resKey)}
                                    onClick={() =>
                                      onKickSavedMember(
                                        currentRoom.savedSessionId!,
                                        reservedCrew.clientId
                                      )
                                    }
                                    className={`px-2 min-h-[28px] border border-red-800/80 text-red-300 hover:bg-red-900/50 text-[10px] cursor-pointer ${lnavCls(resKey)}`}
                                  >
                                    KICK
                                  </button>
                                )}
                              </div>
                            )}
                        </div>
                      );
                    }

                    if (!member) {
                      return (
                        <div
                          key={slotIdx}
                          className="flex items-center justify-between px-3 py-2.5 bg-[#090d14] border border-dashed border-slate-800 text-slate-500"
                        >
                          <span>SLOT {slotIdx + 1} OPEN</span>
                          <span className="text-[10px]">
                            {currentRoom.savedSessionId
                              ? 'RESTRICTED TO SAVED CREW'
                              : `INVITE OR SHARE CODE ${currentRoom.inviteCode}`}
                          </span>
                        </div>
                      );
                    }
                    const memberIsHost = member.id === currentRoom.hostId;
                    const memberIsOriginalOwner =
                      Boolean(currentRoom.originalOwnerId) &&
                      member.id === currentRoom.originalOwnerId;
                    const memberIsSelf = member.id === lobby.clientId;
                    const ownerKey = `owner_${member.id}`;
                    const kickKey = `kick_${member.id}`;
                    return (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#101724] border border-slate-700"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-slate-400 font-bold">P{slotIdx + 1}</span>
                          {(memberIsHost || memberIsOriginalOwner) && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-950/60 border border-amber-500/60 text-amber-300 text-[9px] font-bold">
                              <Crown className="w-3 h-3" />
                              {memberIsOriginalOwner ? 'OWNER' : 'HOST'}
                            </span>
                          )}
                          <span className="font-bold text-slate-100 truncate">
                            {member.username}
                            {memberIsSelf ? ' (YOU)' : ''}
                          </span>
                          {!member.connected && (
                            <span className="text-[10px] text-amber-400">RECONNECTING</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 border ${
                              member.ready
                                ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                                : 'border-red-700/70 bg-red-950/40 text-red-300'
                            }`}
                          >
                            {member.ready ? 'READY' : 'NOT READY'}
                          </span>
                          {isHost && !memberIsSelf && (
                            <>
                              {!currentRoom.savedSessionId && (
                                <button
                                  type="button"
                                  data-lan-nav={ownerKey}
                                  onMouseEnter={() => setNavFocusKey(ownerKey)}
                                  onClick={() => onTransferHost(member.id)}
                                  title="Transfer Party Ownership"
                                  className={`px-2 min-h-[28px] border border-amber-700/70 text-amber-300 hover:bg-amber-900/40 text-[10px] cursor-pointer ${lnavCls(ownerKey)}`}
                                >
                                  OWNER
                                </button>
                              )}
                              <button
                                type="button"
                                data-lan-nav={kickKey}
                                onMouseEnter={() => setNavFocusKey(kickKey)}
                                onClick={() => {
                                  if (currentRoom.savedSessionId && isSavedOwner) {
                                    onKickSavedMember(currentRoom.savedSessionId, member.id);
                                  } else {
                                    onKickPlayer(member.id);
                                  }
                                }}
                                className={`px-2 min-h-[28px] border border-red-800/80 text-red-300 hover:bg-red-900/50 text-[10px] cursor-pointer ${lnavCls(kickKey)}`}
                              >
                                KICK
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Party Ready & Launch Controls */}
                <div className="flex flex-col gap-2 pt-2 mt-auto border-t border-slate-800">
                  <button
                    type="button"
                    data-lan-nav="toggle_ready"
                    onMouseEnter={() => setNavFocusKey('toggle_ready')}
                    onClick={onToggleReady}
                    className={`w-full min-h-[44px] py-2.5 font-bold tracking-[0.14em] border flex items-center justify-center gap-2 cursor-pointer ${
                      selfInRoom?.ready
                        ? 'bg-emerald-700/40 border-emerald-400 text-emerald-200 hover:bg-emerald-700/55'
                        : 'bg-sky-600 hover:bg-sky-500 border-sky-400 text-white'
                    } ${lnavCls('toggle_ready')}`}
                  >
                    <UserCheck className="w-4 h-4" />
                    {selfInRoom?.ready
                      ? 'READY CONFIRMED (CLICK TO UNREADY)'
                      : 'MARK YOURSELF READY'}
                  </button>

                  {isHost ? (
                    <button
                      type="button"
                      data-lan-nav={allReady ? 'start_match' : undefined}
                      disabled={!allReady}
                      onMouseEnter={() => {
                        if (allReady) setNavFocusKey('start_match');
                      }}
                      onClick={onStartMatch}
                      className={`w-full min-h-[46px] py-2.5 px-3 font-bold tracking-[0.14em] flex items-center justify-center gap-2 border transition-colors ${
                        allReady
                          ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white cursor-pointer'
                          : 'bg-[#12161f] border-slate-700 text-slate-400 cursor-not-allowed'
                      } ${allReady ? lnavCls('start_match') : ''}`}
                    >
                      {allReady ? (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          START PARTY MATCH ({currentRoom.players.length}/4 READY)
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="truncate">
                            LOCKED — WAITING FOR {unreadyMembers.length} READY (
                            {unreadyMembers.map((m) => m.username).join(', ')})
                          </span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="text-center text-[11px] text-slate-400 py-1.5 bg-[#090d14] border border-slate-800">
                      {allReady
                        ? `ALL CREW READY — WAITING FOR ${currentRoom.hostUsername} TO START`
                        : `WAITING FOR READY: ${unreadyMembers.map((m) => m.username).join(', ')}`}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handleCreateParty} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    data-lan-nav="party_name_input"
                    onMouseEnter={() => setNavFocusKey('party_name_input')}
                    value={partyNameInput}
                    maxLength={26}
                    onChange={(e) => setPartyNameInput(e.target.value)}
                    placeholder="Custom Party Name..."
                    aria-label="Custom Party Name"
                    className={`flex-1 min-h-[42px] bg-[#080c12] border border-slate-700 focus:border-sky-400 outline-none px-3 py-2 text-slate-100 ${lnavCls('party_name_input')}`}
                  />
                  <button
                    type="submit"
                    data-lan-nav={lobby.connected ? 'create_party' : undefined}
                    disabled={!lobby.connected}
                    onMouseEnter={() => {
                      if (lobby.connected) setNavFocusKey('create_party');
                    }}
                    className={`flex items-center justify-center gap-1.5 px-4 min-h-[42px] bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold cursor-pointer shrink-0 ${lobby.connected ? lnavCls('create_party') : ''}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    CREATE PARTY
                  </button>
                </form>

                {/* Direct Join by Invite Code */}
                <form onSubmit={handleJoinCodeSubmit} className="flex gap-2">
                  <input
                    type="text"
                    data-lan-nav="invite_code_input"
                    onMouseEnter={() => setNavFocusKey('invite_code_input')}
                    value={inviteCodeInput}
                    maxLength={8}
                    onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter 6-char Party Invite Code..."
                    aria-label="Party Invite Code"
                    className={`flex-1 min-h-[40px] bg-[#080c12] border border-slate-700 focus:border-amber-400 outline-none px-3 py-1.5 text-amber-200 uppercase tracking-widest ${lnavCls('invite_code_input')}`}
                  />
                  <button
                    type="submit"
                    data-lan-nav={lobby.connected && inviteCodeInput.trim() ? 'join_code_btn' : undefined}
                    disabled={!lobby.connected || !inviteCodeInput.trim()}
                    onMouseEnter={() => {
                      if (lobby.connected && inviteCodeInput.trim()) setNavFocusKey('join_code_btn');
                    }}
                    className={`px-3.5 min-h-[40px] bg-amber-600/80 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold cursor-pointer shrink-0 ${
                      lobby.connected && inviteCodeInput.trim() ? lnavCls('join_code_btn') : ''
                    }`}
                  >
                    JOIN CODE
                  </button>
                </form>

                {lobby.savedSessions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[10px] tracking-widest text-emerald-400">
                      <span>YOUR SAVED ONLINE MISSIONS</span>
                      <span className="tabular-nums">{lobby.savedSessions.length}</span>
                    </div>
                    <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                      {lobby.savedSessions.map((s) => {
                        const savedKey = `saved_${s.saveId}`;
                        return (
                          <div
                            key={s.saveId}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#0b1518] border border-emerald-800/70 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-100 truncate">{s.partyName}</div>
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                {s.callerRole === 'owner' ? 'OWNER' : 'CREW'} · {s.missionLabel} · KEYS{' '}
                                {s.keysDefeated}/{s.keysRequired}
                              </div>
                            </div>
                            <button
                              type="button"
                              data-lan-nav={!s.callerKicked ? savedKey : undefined}
                              disabled={s.callerKicked}
                              onMouseEnter={() => {
                                if (!s.callerKicked) setNavFocusKey(savedKey);
                              }}
                              onClick={() => onOpenSavedSession(s.saveId)}
                              className={`px-3 min-h-[34px] bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-[10px] cursor-pointer ${
                                !s.callerKicked ? lnavCls(savedKey) : ''
                              }`}
                            >
                              {s.callerKicked
                                ? 'KICKED'
                                : s.activeRoomId
                                  ? 'REJOIN'
                                  : 'RESUME'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] tracking-widest text-slate-400 pt-1">
                  <span>ACTIVE CO-OP PARTIES</span>
                  <span>{filteredRooms.length} FOUND</span>
                </div>

                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {filteredRooms.length === 0 ? (
                    <div className="border border-dashed border-slate-800 px-3 py-6 text-center text-slate-500">
                      NO ACTIVE PARTIES — CREATE ONE ABOVE OR JOIN VIA INVITE CODE
                    </div>
                  ) : (
                    filteredRooms.map((r) => {
                      const canJoin = r.status === 'waiting' && r.players.length < r.maxPlayers;
                      const isSavedMatch = Boolean(r.savedSessionId);
                      const allowSavedHotRejoin =
                        isSavedMatch &&
                        Boolean(
                          r.allowedCrew?.some(
                            (c) => c.clientId === lobby.clientId && !c.kicked
                          )
                        );
                      const joinDisabled = isSavedMatch ? !allowSavedHotRejoin : !canJoin;
                      const roomKey = `room_${r.id}`;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[#101622] border border-slate-700/85 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-100 truncate">{r.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 bg-[#090d14] border border-slate-700 text-amber-300">
                                {r.inviteCode}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              OWNER: <span className="text-sky-300">{r.hostUsername}</span> ·{' '}
                              <span
                                className={
                                  r.status === 'waiting' ? 'text-emerald-400' : 'text-amber-300'
                                }
                              >
                                {r.status === 'waiting' ? 'STAGING' : 'IN MATCH'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 bg-[#090d14] border border-slate-700 tabular-nums text-[11px]">
                              {r.players.length}/{r.maxPlayers}
                            </span>
                            <button
                              type="button"
                              data-lan-nav={!joinDisabled ? roomKey : undefined}
                              disabled={joinDisabled}
                              onMouseEnter={() => {
                                if (!joinDisabled) setNavFocusKey(roomKey);
                              }}
                              onClick={() => onJoinRoom(r.id)}
                              className={`px-3 min-h-[34px] bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-[11px] cursor-pointer ${
                                !joinDisabled ? lnavCls(roomKey) : ''
                              }`}
                            >
                              {allowSavedHotRejoin
                                ? r.status === 'playing'
                                  ? 'REJOIN'
                                  : 'JOIN'
                                : isSavedMatch
                                  ? 'CREW ONLY'
                                  : r.status === 'playing'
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

          {/* Right Column: Username Discovery & Online Players */}
          <div className="lg:col-span-5 bg-[#0c111a] border border-slate-800 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-bold tracking-wider text-slate-200">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                ONLINE PLAYER DISCOVERY
              </span>
              <span className="text-sky-400 tabular-nums">{filteredPlayers.length}</span>
            </div>

            <div className="space-y-1.5 max-h-[310px] overflow-y-auto pr-1">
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
                  const inviteKey = `invite_${pl.id}`;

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
                                ? 'IN YOUR PARTY'
                                : 'IN A PARTY'
                              : 'IN LOBBY'}
                        </div>
                      </div>
                      {canInvite && (
                        <button
                          type="button"
                          data-lan-nav={inviteKey}
                          onMouseEnter={() => setNavFocusKey(inviteKey)}
                          onClick={() => onInvitePlayer(pl.id)}
                          className={`flex items-center gap-1 px-2.5 min-h-[32px] bg-sky-700/40 hover:bg-sky-600/60 border border-sky-400/70 text-sky-200 text-[10px] font-bold cursor-pointer ${lnavCls(inviteKey)}`}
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

      {editingField === 'username' && (
        <ControllerTextPad
          label="EDIT CREW USERNAME"
          initialValue={draftName}
          maxLength={18}
          onApply={(next) => {
            const cleaned = next.trim().slice(0, 18);
            if (cleaned) {
              setDraftName(cleaned);
              onUpdateUsername(cleaned);
            }
          }}
          onClose={() => setEditingField(null)}
          subscribeNav={subscribeNav}
        />
      )}
      {editingField === 'search' && (
        <ControllerTextPad
          label="SEARCH PLAYERS OR PARTY CODE"
          initialValue={searchQuery}
          maxLength={24}
          onApply={(next) => setSearchQuery(next)}
          onClose={() => setEditingField(null)}
          subscribeNav={subscribeNav}
        />
      )}
      {editingField === 'partyName' && (
        <ControllerTextPad
          label="CUSTOM PARTY NAME"
          initialValue={partyNameInput}
          maxLength={26}
          onApply={(next) => setPartyNameInput(next)}
          onClose={() => setEditingField(null)}
          subscribeNav={subscribeNav}
        />
      )}
      {editingField === 'inviteCode' && (
        <ControllerTextPad
          label="ENTER PARTY INVITE CODE"
          initialValue={inviteCodeInput}
          maxLength={8}
          uppercase
          onApply={(next) => setInviteCodeInput(next.toUpperCase())}
          onClose={() => setEditingField(null)}
          subscribeNav={subscribeNav}
        />
      )}
    </div>
  );
};
