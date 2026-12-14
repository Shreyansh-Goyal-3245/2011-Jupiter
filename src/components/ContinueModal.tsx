import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  HardDrive,
  Play,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  LanLobbyState,
  MenuNavEvent,
  OfflineSaveRecord,
  OnlineSavedSessionSummary,
  PlayerCount,
} from '../game/types';

interface ContinueModalProps {
  offlineSaves: OfflineSaveRecord[];
  offlineCorruptCount: number;
  offlineLoadError: string | null;
  lanLobby: LanLobbyState;
  localNetworkEnabled: boolean;
  onResumeOffline: (save: OfflineSaveRecord, requestedCount: PlayerCount) => string | null;
  onDeleteOffline: (saveId: string) => void;
  onCleanCorruptOffline: () => void;
  onEnableLocalNetwork: () => void;
  onRefreshOnlineSaves: () => void;
  onOpenSavedOnlineSession: (saveId: string) => void;
  onKickSavedMember: (saveId: string, targetClientId: string) => void;
  onRestoreSavedMember: (saveId: string, targetClientId: string) => void;
  onDeleteOnlineSession: (saveId: string) => void;
  onClearOnlineError: () => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

function formatSavedDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'RECENT';
  }
}

export const ContinueModal: React.FC<ContinueModalProps> = ({
  offlineSaves,
  offlineCorruptCount,
  offlineLoadError,
  lanLobby,
  localNetworkEnabled,
  onResumeOffline,
  onDeleteOffline,
  onCleanCorruptOffline,
  onEnableLocalNetwork,
  onRefreshOnlineSaves,
  onOpenSavedOnlineSession,
  onKickSavedMember,
  onRestoreSavedMember,
  onDeleteOnlineSession,
  onClearOnlineError,
  onClose,
  subscribeNav,
}) => {
  const [activeTab, setActiveTab] = useState<'offline' | 'online'>(() =>
    offlineSaves.length === 0 && lanLobby.savedSessions.length > 0 ? 'online' : 'offline'
  );
  const [focusKey, setFocusKey] = useState<string>(() =>
    offlineSaves.length === 0 && lanLobby.savedSessions.length > 0 ? 'tab_online' : 'tab_offline'
  );
  const [resumeCounts, setResumeCounts] = useState<Record<string, PlayerCount>>({});
  const [offlineActionError, setOfflineActionError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (localNetworkEnabled && lanLobby.connected) {
      onRefreshOnlineSaves();
    }
  }, [localNetworkEnabled, lanLobby.connected, onRefreshOnlineSaves]);

  const counts: PlayerCount[] = [1, 2, 3, 4];

  const getSelectedCount = (save: OfflineSaveRecord): PlayerCount =>
    resumeCounts[save.saveId] ?? save.playerCount;

  const handleResumeClick = (save: OfflineSaveRecord) => {
    const requested = getSelectedCount(save);
    if (requested > save.playerCount) {
      setOfflineActionError(
        `Cannot add new players when continuing a ${save.playerCount}P save.`
      );
      return;
    }
    const err = onResumeOffline(save, requested);
    if (err) {
      setOfflineActionError(err);
    } else {
      setOfflineActionError(null);
    }
  };

  useEffect(() => {
    const target = scrollContainerRef.current?.querySelector(`[data-cnav="${focusKey}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusKey, activeTab]);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'back' || ev === 'pause') {
        onClose();
        return;
      }

      const items = Array.from(
        scrollContainerRef.current?.querySelectorAll<HTMLElement>('[data-cnav]:not(:disabled)') ?? []
      );
      if (items.length === 0) return;

      const curIdx = items.findIndex((el) => el.dataset.cnav === focusKey);

      if (ev === 'right' && focusKey === 'tab_offline') {
        setActiveTab('online');
        setFocusKey('tab_online');
        return;
      }
      if (ev === 'left' && focusKey === 'tab_online') {
        setActiveTab('offline');
        setFocusKey('tab_offline');
        return;
      }

      if (ev === 'up' || ev === 'left') {
        const nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
        const nextKey = items[nextIdx]?.dataset.cnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'down' || ev === 'right') {
        const nextIdx = curIdx < 0 || curIdx >= items.length - 1 ? 0 : curIdx + 1;
        const nextKey = items[nextIdx]?.dataset.cnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'confirm') {
        const activeEl = curIdx >= 0 ? items[curIdx] : items[0];
        activeEl?.click();
      }
    });
  }, [subscribeNav, onClose, focusKey]);

  const cnavCls = (key: string) =>
    focusKey === key ? 'ring-2 ring-white outline-none' : '';

  const onlineNeedsConnect = !localNetworkEnabled || !lanLobby.connected;

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-2.5 sm:p-5 safe-pad">
      <div
        ref={scrollContainerRef}
        className="w-full max-w-4xl bg-[#080c12] border border-slate-700 p-3.5 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] flex flex-col gap-3.5 overflow-y-auto"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="text-[10px] tracking-[0.22em] text-sky-400 uppercase">
              MISSION ARCHIVE RECOVERY
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-[0.14em] text-white">
              CONTINUE SAVED RUN
            </h2>
          </div>
          <button
            type="button"
            data-cnav="close_modal"
            onMouseEnter={() => setFocusKey('close_modal')}
            onClick={onClose}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer ${cnavCls('close_modal')}`}
            aria-label="Close Continue Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            data-cnav="tab_offline"
            onMouseEnter={() => setFocusKey('tab_offline')}
            onClick={() => {
              setActiveTab('offline');
              setFocusKey('tab_offline');
            }}
            className={`min-h-[46px] px-3 py-2 border font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'offline'
                ? 'bg-sky-600/25 border-sky-400 text-sky-100'
                : 'bg-[#0c121b] border-slate-800 text-slate-400 hover:text-slate-200'
            } ${cnavCls('tab_offline')}`}
          >
            <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
            <span>OFFLINE RUNS</span>
            <span className="tabular-nums text-[11px] text-sky-300">({offlineSaves.length})</span>
          </button>

          <button
            type="button"
            data-cnav="tab_online"
            onMouseEnter={() => setFocusKey('tab_online')}
            onClick={() => {
              setActiveTab('online');
              setFocusKey('tab_online');
            }}
            className={`min-h-[46px] px-3 py-2 border font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'online'
                ? 'bg-emerald-600/20 border-emerald-400 text-emerald-100'
                : 'bg-[#0c121b] border-slate-800 text-slate-400 hover:text-slate-200'
            } ${cnavCls('tab_online')}`}
          >
            <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>ONLINE CO-OP SAVES</span>
            <span className="tabular-nums text-[11px] text-emerald-300">
              ({lanLobby.savedSessions.length})
            </span>
          </button>
        </div>

        {/* OFFLINE TAB */}
        {activeTab === 'offline' && (
          <div className="space-y-3 text-xs">
            {(offlineCorruptCount > 0 || offlineLoadError) && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-950/75 border border-amber-500/80 px-3 py-2.5 text-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {offlineLoadError ||
                      `${offlineCorruptCount} corrupted offline save entry detected.`}
                  </span>
                </div>
                <button
                  type="button"
                  data-cnav="clean_corrupt"
                  onMouseEnter={() => setFocusKey('clean_corrupt')}
                  onClick={onCleanCorruptOffline}
                  className={`px-3 min-h-[36px] bg-amber-700/60 hover:bg-amber-600/80 border border-amber-400 text-white font-bold text-[11px] cursor-pointer ${cnavCls('clean_corrupt')}`}
                >
                  CLEAN CORRUPTED ENTRIES
                </button>
              </div>
            )}

            {offlineActionError && (
              <div className="flex items-center justify-between gap-2 bg-red-950/80 border border-red-500/80 px-3 py-2 text-red-200">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{offlineActionError}</span>
                </div>
                <button
                  type="button"
                  data-cnav="dismiss_offline_err"
                  onMouseEnter={() => setFocusKey('dismiss_offline_err')}
                  onClick={() => setOfflineActionError(null)}
                  className={`min-w-[32px] min-h-[32px] flex items-center justify-center text-red-300 hover:text-white cursor-pointer ${cnavCls('dismiss_offline_err')}`}
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {offlineSaves.length === 0 ? (
              <div className="border border-dashed border-slate-800 bg-[#0b1018] px-4 py-10 text-center space-y-2">
                <div className="text-sm font-bold text-slate-300 tracking-wider">
                  NO SAVED OFFLINE RUNS FOUND
                </div>
                <p className="text-slate-400 max-w-md mx-auto">
                  Start a 1–4 player offline mission from the Main Menu. Progress autosaves
                  automatically while exploring and whenever you pause or exit.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {offlineSaves.map((save) => {
                  const selectedCount = getSelectedCount(save);
                  const omittedCount = save.playerCount - selectedCount;
                  const deleteKey = `delete_off_${save.saveId}`;
                  const resumeKey = `resume_off_${save.saveId}`;
                  return (
                    <div
                      key={save.saveId}
                      className="bg-[#0c111a] border border-slate-700/85 p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-white tracking-wider">
                              {save.saveName}
                            </span>
                            <span className="text-[11px] font-bold text-sky-300 tabular-nums">
                              {save.playerCount}P CREW
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatSavedDate(save.savedAt)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-1 tabular-nums">
                            {save.summary.sectorName} · {save.summary.missionLabel} ·{' '}
                            {formatTime(save.elapsedSeconds)} · KEYS {save.keysDefeated}/
                            {save.keysRequired}
                          </div>
                        </div>

                        <button
                          type="button"
                          data-cnav={deleteKey}
                          onMouseEnter={() => setFocusKey(deleteKey)}
                          onClick={() => onDeleteOffline(save.saveId)}
                          className={`min-w-[40px] min-h-[40px] px-2.5 flex items-center justify-center gap-1 border border-red-900/80 bg-red-950/40 hover:bg-red-900/60 text-red-300 text-[10px] cursor-pointer ${cnavCls(deleteKey)}`}
                          title="Delete offline save"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">DELETE</span>
                        </button>
                      </div>

                      {/* Saved Crew Roster Snapshot */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {save.players.map((sp, idx) => {
                          const willBeDormant = idx >= selectedCount;
                          return (
                            <div
                              key={sp.slotIndex}
                              className={`px-2.5 py-2 border text-[11px] ${
                                willBeDormant
                                  ? 'bg-[#090d14] border-slate-800/80 text-slate-500'
                                  : 'bg-[#101824] border-slate-700 text-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold">
                                <span>{sp.label || `P${idx + 1}`}</span>
                                <span
                                  className={`tabular-nums ${
                                    sp.downed
                                      ? 'text-red-400'
                                      : sp.escaped
                                        ? 'text-emerald-400'
                                        : 'text-emerald-300'
                                  }`}
                                >
                                  {sp.escaped
                                    ? 'ESCAPED'
                                    : sp.downed
                                      ? 'DOWN'
                                      : `${Math.round(sp.hp)} HP`}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {willBeDormant ? 'PRESERVED ON DISK' : sp.sectorName}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Active Player Count Selection & Resume Button */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                        <div className="space-y-1">
                          <div className="text-[10px] text-slate-400 tracking-wider">
                            ACTIVE PLAYERS TO RESUME (MAX {save.playerCount}P)
                          </div>
                          <div className="flex items-center gap-1.5">
                            {counts.map((c) => {
                              const disallowed = c > save.playerCount;
                              const selected = selectedCount === c;
                              const countKey = `count_${save.saveId}_${c}`;
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  data-cnav={disallowed ? undefined : countKey}
                                  disabled={disallowed}
                                  title={
                                    disallowed
                                      ? `Cannot add new players to a ${save.playerCount}P save`
                                      : `Resume with ${c} active player${c > 1 ? 's' : ''}`
                                  }
                                  onMouseEnter={() => {
                                    if (!disallowed) setFocusKey(countKey);
                                  }}
                                  onClick={() => {
                                    setOfflineActionError(null);
                                    setResumeCounts((prev) => ({
                                      ...prev,
                                      [save.saveId]: c,
                                    }));
                                  }}
                                  className={`min-w-[46px] min-h-[44px] px-2.5 border font-bold tabular-nums transition-colors ${
                                    disallowed
                                      ? 'bg-[#080b10] border-slate-800/70 text-slate-600 cursor-not-allowed'
                                      : selected
                                        ? 'bg-sky-600/35 border-sky-400 text-white cursor-pointer'
                                        : 'bg-[#0f1622] border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer'
                                  } ${!disallowed ? cnavCls(countKey) : ''}`}
                                >
                                  {c}P
                                </button>
                              );
                            })}
                          </div>
                          {omittedCount > 0 && (
                            <div className="text-[10px] text-amber-300">
                              {omittedCount} omitted slot{omittedCount > 1 ? 's' : ''} remain safely
                              preserved with full gear on disk.
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          data-cnav={resumeKey}
                          onMouseEnter={() => setFocusKey(resumeKey)}
                          onClick={() => handleResumeClick(save)}
                          className={`min-h-[46px] px-5 bg-sky-600 hover:bg-sky-500 text-white font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 cursor-pointer shrink-0 ${cnavCls(resumeKey)}`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          RESUME {selectedCount}P RUN
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ONLINE CO-OP TAB */}
        {activeTab === 'online' && (
          <div className="space-y-3 text-xs">
            {onlineNeedsConnect && (
              <div className="border border-slate-700 bg-[#0b1018] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-100">
                      {!localNetworkEnabled
                        ? 'LOCAL NETWORK / ONLINE CO-OP IS CURRENTLY OFF'
                        : lanLobby.reconnecting
                          ? 'RECONNECTING TO CO-OP SERVER...'
                          : 'NOT CONNECTED TO CO-OP PARTY SERVER'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Connect to inspect your server-verified online party saves and rejoin crew slots.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-cnav="connect_online"
                  onMouseEnter={() => setFocusKey('connect_online')}
                  onClick={onEnableLocalNetwork}
                  className={`min-h-[44px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold tracking-wider flex items-center gap-2 cursor-pointer shrink-0 ${cnavCls('connect_online')}`}
                >
                  <Wifi className="w-4 h-4" />
                  {localNetworkEnabled ? 'RETRY CONNECTION' : 'ENABLE & CONNECT'}
                </button>
              </div>
            )}

            {localNetworkEnabled && lanLobby.connected && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0b1018] border border-slate-800 px-3 py-2 text-[11px]">
                <div className="flex items-center gap-2 text-emerald-300">
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    AUTHENTICATED AS <strong>{lanLobby.username}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  data-cnav="refresh_online"
                  onMouseEnter={() => setFocusKey('refresh_online')}
                  onClick={onRefreshOnlineSaves}
                  className={`min-h-[36px] px-3 border border-slate-700 hover:border-sky-400 text-sky-300 font-bold flex items-center gap-1.5 cursor-pointer ${cnavCls('refresh_online')}`}
                >
                  <RotateCcw className="w-3 h-3" />
                  REFRESH SAVES
                </button>
              </div>
            )}

            {Boolean(lanLobby.savedSessionsCorruptCount && lanLobby.savedSessionsCorruptCount > 0) && (
              <div className="flex items-center gap-2 bg-amber-950/75 border border-amber-500/80 px-3 py-2 text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Server quarantined {lanLobby.savedSessionsCorruptCount} corrupted online save entry.
                </span>
              </div>
            )}

            {lanLobby.error && (
              <div className="flex items-center justify-between gap-2 bg-red-950/80 border border-red-500/80 px-3 py-2 text-red-200">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{lanLobby.error}</span>
                </div>
                <button
                  type="button"
                  data-cnav="dismiss_online_err"
                  onMouseEnter={() => setFocusKey('dismiss_online_err')}
                  onClick={onClearOnlineError}
                  className={`min-w-[32px] min-h-[32px] flex items-center justify-center text-red-300 hover:text-white cursor-pointer ${cnavCls('dismiss_online_err')}`}
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {lanLobby.connected && lanLobby.savedSessions.length === 0 ? (
              <div className="border border-dashed border-slate-800 bg-[#0b1018] px-4 py-10 text-center space-y-2">
                <div className="text-sm font-bold text-slate-300 tracking-wider">
                  NO AUTHORIZED ONLINE CO-OP SAVES FOUND
                </div>
                <p className="text-slate-400 max-w-md mx-auto">
                  Only the original Party Owner and non-kicked crew members can view or resume a saved
                  online mission. Host a LAN co-op match and click Save Online Progress from the Pause
                  menu.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {lanLobby.savedSessions.map((session: OnlineSavedSessionSummary) => {
                  const isOwner = session.callerRole === 'owner';
                  const isBlocked = session.callerKicked;
                  const deleteOnKey = `delete_on_${session.saveId}`;
                  const openOnKey = `open_on_${session.saveId}`;
                  const activeRoom = session.activeRoomId
                    ? lanLobby.rooms.find((r) => r.id === session.activeRoomId) ?? null
                    : null;
                  const actionLabel = isBlocked
                    ? 'ACCESS BLOCKED (KICKED)'
                    : activeRoom?.status === 'playing'
                      ? 'REJOIN ACTIVE MATCH'
                      : activeRoom
                        ? 'JOIN STAGING ROOM'
                        : 'OPEN STAGING ROOM';
                  const actionDisabled = !lanLobby.connected || isBlocked;

                  return (
                    <div
                      key={session.saveId}
                      className="bg-[#0c111a] border border-slate-700/85 p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-white tracking-wider">
                              {session.partyName}
                            </span>
                            <span className="text-[11px] font-bold text-amber-300">
                              CODE {session.inviteCode}
                            </span>
                            {isOwner ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                                <Crown className="w-3 h-3" />
                                YOU (OWNER)
                              </span>
                            ) : isBlocked ? (
                              <span className="text-[10px] font-bold text-red-400">
                                KICKED BY OWNER
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-300">
                                CREW MEMBER
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-1 tabular-nums">
                            OWNER: {session.ownerUsername} · {session.missionLabel} · KEYS{' '}
                            {session.keysDefeated}/{session.keysRequired} ·{' '}
                            {formatTime(session.elapsedSeconds)} · UPDATED{' '}
                            {formatSavedDate(session.updatedAt)}
                          </div>
                        </div>

                        {isOwner && (
                          <button
                            type="button"
                            data-cnav={deleteOnKey}
                            onMouseEnter={() => setFocusKey(deleteOnKey)}
                            onClick={() => onDeleteOnlineSession(session.saveId)}
                            className={`min-w-[40px] min-h-[40px] px-2.5 flex items-center justify-center gap-1 border border-red-900/80 bg-red-950/40 hover:bg-red-900/60 text-red-300 text-[10px] cursor-pointer ${cnavCls(deleteOnKey)}`}
                            title="Delete saved online session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">DELETE</span>
                          </button>
                        )}
                      </div>

                      {/* Crew Membership & Owner Kick / Restore Controls */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] text-slate-400 tracking-wider">
                          AUTHORIZED CREW SLOTS ({session.crewCount})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {session.allowedCrew.map((member) => {
                            const memberIsOwner = member.clientId === session.ownerClientId;
                            const joinedInRoom = Boolean(
                              activeRoom?.players.some((rp) => rp.id === member.clientId)
                            );
                            const isOnlineNow = lanLobby.playersOnline.some(
                              (op) => op.id === member.clientId && op.connected
                            );
                            const crewBtnKey = `crew_${session.saveId}_${member.clientId}`;
                            return (
                              <div
                                key={member.clientId}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#101724] border border-slate-800"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-slate-400 tabular-nums">
                                      P{member.slotIndex + 1}
                                    </span>
                                    {memberIsOwner && (
                                      <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                                    )}
                                    <span className="font-bold text-slate-100 truncate">
                                      {member.username}
                                    </span>
                                  </div>
                                  <div className="text-[10px]">
                                    {member.kicked ? (
                                      <span className="text-red-400">Kicked</span>
                                    ) : joinedInRoom ? (
                                      <span className="text-emerald-300">In Room</span>
                                    ) : isOnlineNow ? (
                                      <span className="text-sky-300">Online</span>
                                    ) : (
                                      <span className="text-slate-400">Offline (Slot Saved)</span>
                                    )}
                                  </div>
                                </div>

                                {isOwner && !memberIsOwner && (
                                  <div>
                                    {member.kicked ? (
                                      <button
                                        type="button"
                                        data-cnav={crewBtnKey}
                                        onMouseEnter={() => setFocusKey(crewBtnKey)}
                                        onClick={() =>
                                          onRestoreSavedMember(session.saveId, member.clientId)
                                        }
                                        className={`min-h-[34px] px-2.5 border border-emerald-500/70 bg-emerald-950/50 hover:bg-emerald-900/70 text-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer ${cnavCls(crewBtnKey)}`}
                                      >
                                        <UserCheck className="w-3 h-3" />
                                        RESTORE
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        data-cnav={crewBtnKey}
                                        onMouseEnter={() => setFocusKey(crewBtnKey)}
                                        onClick={() =>
                                          onKickSavedMember(session.saveId, member.clientId)
                                        }
                                        className={`min-h-[34px] px-2.5 border border-red-700/80 bg-red-950/45 hover:bg-red-900/70 text-red-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer ${cnavCls(crewBtnKey)}`}
                                      >
                                        <UserX className="w-3 h-3" />
                                        KICK
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="text-[10px] text-slate-400">
                          {activeRoom
                            ? `Active room ${activeRoom.status === 'playing' ? 'in progress' : 'staging'} (${activeRoom.players.length}/${activeRoom.maxPlayers} joined)`
                            : 'Absent crew members keep their exact slot and gear until they rejoin.'}
                        </div>
                        <button
                          type="button"
                          data-cnav={actionDisabled ? undefined : openOnKey}
                          disabled={actionDisabled}
                          onMouseEnter={() => {
                            if (!actionDisabled) setFocusKey(openOnKey);
                          }}
                          onClick={() => onOpenSavedOnlineSession(session.saveId)}
                          className={`min-h-[46px] px-5 font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 shrink-0 ${
                            actionDisabled
                              ? 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                          } ${!actionDisabled ? cnavCls(openOnKey) : ''}`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          {actionLabel}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
