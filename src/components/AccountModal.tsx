import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { MenuNavEvent } from '../game/types';

type AccountSection = 'status' | 'planet_games' | 'jupiter' | 'disconnect';

interface AccountModalProps {
  accountMode: 'guest' | 'jupiter' | 'planet_games';
  pgUsernameKey: string | null;
  pgUsername: string | null;
  accountStatusMsg: string | null;
  onVerifyPgToken: (token: string) => Promise<{ usernameKey: string; username: string; displayName?: string | null } | null>;
  onLinkPlanetGamesAccount: (usernameKey: string, username: string, displayName?: string | null) => Promise<void>;
  onCreateJupiterAccount: (username: string) => Promise<void>;
  onDisconnectAccount: () => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

const MODE_LABELS: Record<'guest' | 'jupiter' | 'planet_games', string> = {
  guest: 'GUEST (LOCAL ONLY)',
  jupiter: 'JUPITER ACCOUNT',
  planet_games: 'PLANET GAMES',
};

const MODE_ICONS: Record<'guest' | 'jupiter' | 'planet_games', React.ReactNode> = {
  guest: <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />,
  jupiter: <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />,
  planet_games: <Star className="w-4 h-4 text-sky-400 shrink-0" />,
};

const SECTIONS: AccountSection[] = ['status', 'planet_games', 'jupiter', 'disconnect'];

export const AccountModal: React.FC<AccountModalProps> = ({
  accountMode,
  pgUsernameKey,
  pgUsername,
  accountStatusMsg,
  onVerifyPgToken,
  onLinkPlanetGamesAccount,
  onCreateJupiterAccount,
  onDisconnectAccount,
  onClose,
  subscribeNav,
}) => {
  const [activeSection, setActiveSection] = useState<AccountSection>('status');
  const [focusKey, setFocusKey] = useState<string>('status_tab');
  const [pgTokenInput, setPgTokenInput] = useState('');
  const [jupiterUsernameInput, setJupiterUsernameInput] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [jupiterError, setJupiterError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const target = scrollContainerRef.current?.querySelector(`[data-acnav="${focusKey}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusKey, activeSection]);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'back' || ev === 'pause') {
        onClose();
        return;
      }

      if (ev === 'left' || ev === 'right') {
        const curIdx = SECTIONS.indexOf(activeSection);
        const nextIdx = ev === 'left' ? curIdx - 1 : curIdx + 1;
        if (nextIdx >= 0 && nextIdx < SECTIONS.length) {
          setActiveSection(SECTIONS[nextIdx]);
          setFocusKey(`${SECTIONS[nextIdx]}_tab`);
        }
        return;
      }

      const items = Array.from(
        scrollContainerRef.current?.querySelectorAll<HTMLElement>('[data-acnav]:not(:disabled)') ?? []
      );
      if (items.length === 0) return;
      const curIdx = items.findIndex((el) => el.dataset.acnav === focusKey);

      if (ev === 'up') {
        const nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
        const nextKey = items[nextIdx]?.dataset.acnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'down') {
        const nextIdx = curIdx < 0 || curIdx >= items.length - 1 ? 0 : curIdx + 1;
        const nextKey = items[nextIdx]?.dataset.acnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'confirm') {
        const activeEl = curIdx >= 0 ? items[curIdx] : items[0];
        activeEl?.click();
      }
    });
  }, [subscribeNav, onClose, focusKey, activeSection]);

  const tabCls = (key: string) =>
    focusKey === key ? 'ring-2 ring-white outline-none' : '';

  const isLinked = accountMode === 'planet_games' && Boolean(pgUsernameKey);
  const isJupiter = accountMode === 'jupiter';

  const handleVerifyAndLink = async () => {
    const token = pgTokenInput.trim();
    if (!token) {
      setTokenError('Enter a Planet Games identity token.');
      return;
    }
    setTokenError(null);
    setIsVerifying(true);
    try {
      const account = await onVerifyPgToken(token);
      if (account) {
        setPgTokenInput('');
        await onLinkPlanetGamesAccount(account.usernameKey, account.username, account.displayName ?? null);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCreateJupiter = async () => {
    const username = jupiterUsernameInput.trim();
    if (!username) {
      setJupiterError('Enter a Jupiter account username.');
      return;
    }
    setJupiterError(null);
    setIsCreating(true);
    try {
      await onCreateJupiterAccount(username);
      setJupiterUsernameInput('');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-2.5 sm:p-5 safe-pad">
      <div
        ref={scrollContainerRef}
        className="w-full max-w-3xl bg-[#080c12] border border-slate-700 p-3.5 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] flex flex-col gap-3.5 overflow-y-auto"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="text-[10px] tracking-[0.22em] text-sky-400 uppercase">
              CREW IDENTITY &amp; ACCOUNT
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-[0.14em] text-white">
              ACCOUNT MODE
            </h2>
          </div>
          <button
            type="button"
            data-acnav="close_modal"
            onMouseEnter={() => setFocusKey('close_modal')}
            onClick={onClose}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer ${tabCls('close_modal')}`}
            aria-label="Close Account Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-4 gap-1 text-xs">
          {SECTIONS.map((section) => {
            const active = activeSection === section;
            const label =
              section === 'status' ? 'STATUS' : section === 'planet_games' ? 'PLANET GAMES' : section === 'jupiter' ? 'JUPITER' : 'DISCONNECT';
            return (
              <button
                key={section}
                type="button"
                data-acnav={`${section}_tab`}
                onMouseEnter={() => setFocusKey(`${section}_tab`)}
                onClick={() => {
                  setActiveSection(section);
                  setFocusKey(`${section}_tab`);
                }}
                className={`min-h-[44px] px-2 py-2 border font-bold tracking-widest flex items-center justify-center gap-1 cursor-pointer text-[10px] ${
                  active
                    ? 'bg-sky-600/25 border-sky-400 text-sky-100'
                    : 'bg-[#0c121b] border-slate-800 text-slate-400 hover:text-slate-200'
                } ${tabCls(`${section}_tab`)}`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* STATUS SECTION */}
        {activeSection === 'status' && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#0c111a] border border-slate-700/85 p-4 rounded">
              <div className="flex items-center gap-3 mb-3">
                {MODE_ICONS[accountMode]}
                <div>
                  <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                    CURRENT MODE
                  </div>
                  <div className="text-sm font-bold text-white">
                    {MODE_LABELS[accountMode]}
                  </div>
                </div>
              </div>
              {isLinked && (
                <div className="flex items-center gap-2 text-emerald-300 mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-bold">Linked as <strong>{pgUsername}</strong> ({pgUsernameKey})</span>
                </div>
              )}
              {isJupiter && (
                <div className="flex items-center gap-2 text-emerald-300 mb-2">
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-bold">Independent Jupiter account: <strong>{pgUsername}</strong></span>
                </div>
              )}
              {accountMode === 'guest' && (
                <div className="flex items-center gap-2 text-amber-400 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-bold">Guest mode — no account linked</span>
                </div>
              )}
              {accountStatusMsg && (
                <div
                  className={`px-3 py-2 border rounded text-[11px] font-bold ${
                    accountStatusMsg.includes('VERIFIED') || accountStatusMsg.includes('LINKED') || accountStatusMsg.includes('JUPITER ACCOUNT')
                      ? 'bg-emerald-950/75 border-emerald-500/75 text-emerald-200'
                      : accountStatusMsg.includes('DISCONNECTED')
                        ? 'bg-amber-950/75 border-amber-500/75 text-amber-200'
                        : 'bg-red-950/80 border-red-500/80 text-red-200'
                  }`}
                >
                  {accountStatusMsg}
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-400 tracking-wider leading-relaxed">
              <strong>Three account modes:</strong>
              <ul className="list-disc list-inside mt-1 space-y-0.5">
                <li>Guest — Play locally with no account. Saves stay on this device only.</li>
                <li>Jupiter — Independent Jupiter-only account. Progress tied to your Jupiter identity.</li>
                <li>Planet Games — Link your Planet Games account for cross-game identity and co-op saves.</li>
              </ul>
            </div>
          </div>
        )}

        {/* PLANET GAMES SECTION */}
        {activeSection === 'planet_games' && (
          <div className="space-y-3 text-xs">
            {isLinked ? (
              <div className="bg-[#0c111a] border border-emerald-500/75 p-4 rounded">
                <div className="flex items-center gap-3 mb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                      PLANET GAMES LINKED
                    </div>
                    <div className="text-sm font-bold text-white">{pgUsername}</div>
                    <div className="text-[10px] text-slate-400">Key: {pgUsernameKey}</div>
                  </div>
                </div>
                <p className="text-slate-300 mb-3">
                  Your Jupiter client is linked to Planet Games account <strong>{pgUsername}</strong>.
                  Online co-op saves and crew invites will use this identity.
                </p>
                <button
                  type="button"
                  data-acnav="disconnect_pg"
                  onMouseEnter={() => setFocusKey('disconnect_pg')}
                  onClick={onDisconnectAccount}
                  className="min-h-[44px] px-5 bg-red-950/60 hover:bg-red-900/70 border border-red-700 text-red-200 font-bold tracking-widest cursor-pointer flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" /> DISCONNECT PLANET GAMES
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-[#0c111a] border border-slate-700/85 p-4 rounded">
                  <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400 mb-2">
                    LINK PLANET GAMES ACCOUNT
                  </div>
                  <p className="text-slate-300 text-xs mb-3">
                    Enter your Planet Games identity token to link your Jupiter client to your Planet Games account.
                  </p>
                  <input
                    type="text"
                    placeholder="Planet Games token"
                    value={pgTokenInput}
                    onChange={(e) => setPgTokenInput(e.target.value)}
                    className="w-full bg-[#0d131d] border border-slate-700 focus:border-sky-400 outline-none px-3 py-1.5 text-slate-100 text-xs mb-3"
                  />
                  {tokenError && (
                    <div className="flex items-center gap-2 bg-red-950/80 border border-red-500/80 px-3 py-2 text-red-200 mb-3">
                      <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span className="text-[10px]">{tokenError}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    data-acnav="verify_link"
                    onMouseEnter={() => setFocusKey('verify_link')}
                    onClick={handleVerifyAndLink}
                    disabled={isVerifying}
                    className={`min-h-[44px] px-5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold tracking-widest cursor-pointer ${
                      isVerifying ? 'opacity-60' : ''
                    }`}
                  >
                    {isVerifying ? 'VERIFYING...' : 'VERIFY & LINK'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* JUPITER SECTION */}
        {activeSection === 'jupiter' && (
          <div className="space-y-3 text-xs">
            {isJupiter ? (
              <div className="bg-[#0c111a] border border-emerald-500/75 p-4 rounded">
                <div className="flex items-center gap-3 mb-3">
                  <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                      JUPITER ACCOUNT ACTIVE
                    </div>
                    <div className="text-sm font-bold text-white">{pgUsername}</div>
                  </div>
                </div>
                <p className="text-slate-300 mb-3">
                  Running under independent Jupiter account <strong>{pgUsername}</strong>.
                  Offline saves and local progress are tied to this identity.
                </p>
                <button
                  type="button"
                  data-acnav="disconnect_jupiter"
                  onMouseEnter={() => setFocusKey('disconnect_jupiter')}
                  onClick={onDisconnectAccount}
                  className="min-h-[44px] px-5 bg-red-950/60 hover:bg-red-900/70 border border-red-700 text-red-200 font-bold tracking-widest cursor-pointer flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" /> DISCONNECT JUPITER ACCOUNT
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-[#0c111a] border border-slate-700/85 p-4 rounded">
                  <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400 mb-2">
                    CREATE JUPITER ACCOUNT
                  </div>
                  <p className="text-slate-300 text-xs mb-3">
                    Create an independent Jupiter-only account. Not linked to Planet Games.
                  </p>
                  <input
                    type="text"
                    placeholder="Username (max 18 chars)"
                    value={jupiterUsernameInput}
                    onChange={(e) => setJupiterUsernameInput(e.target.value.slice(0, 18))}
                    className="w-full bg-[#0d131d] border border-slate-700 focus:border-sky-400 outline-none px-3 py-1.5 text-slate-100 text-xs mb-3"
                  />
                  {jupiterError && (
                    <div className="flex items-center gap-2 bg-red-950/80 border border-red-500/80 px-3 py-2 text-red-200 mb-3">
                      <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span className="text-[10px]">{jupiterError}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    data-acnav="create_jupiter"
                    onMouseEnter={() => setFocusKey('create_jupiter')}
                    onClick={handleCreateJupiter}
                    disabled={isCreating}
                    className={`min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold tracking-widest cursor-pointer ${
                      isCreating ? 'opacity-60' : ''
                    }`}
                  >
                    {isCreating ? 'CREATING...' : 'CREATE ACCOUNT'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DISCONNECT SECTION */}
        {activeSection === 'disconnect' && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#0c111a] border border-amber-500/75 p-4 rounded">
              <div className="flex items-center gap-3 mb-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                    RETURN TO GUEST MODE
                  </div>
                  <div className="text-sm font-bold text-white">
                    {accountMode !== 'guest' ? 'Currently linked' : 'Already in guest mode'}
                  </div>
                </div>
              </div>
              <p className="text-slate-300 text-xs mb-4">
                Disconnecting will return you to guest (local-only) mode. Offline saves remain on this device.
                Planet Games link will be removed from this session.
              </p>
              <button
                type="button"
                data-acnav="confirm_disconnect"
                onMouseEnter={() => setFocusKey('confirm_disconnect')}
                onClick={onDisconnectAccount}
                className={`min-h-[44px] px-5 bg-red-600 hover:bg-red-500 text-white font-bold tracking-widest cursor-pointer flex items-center gap-2 ${
                  accountMode === 'guest' ? 'opacity-50 cursor-not-allowed' : ''
                }`}
                disabled={accountMode === 'guest'}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" /> {accountMode === 'guest' ? 'ALREADY GUEST' : 'DISCONNECT & RETURN TO GUEST'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
