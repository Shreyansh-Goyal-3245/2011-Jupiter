import React, { useEffect, useState } from 'react';
import { Delete, Gamepad2, X } from 'lucide-react';
import { MenuNavEvent } from '../game/types';

interface ControllerTextPadProps {
  label: string;
  initialValue: string;
  maxLength: number;
  uppercase?: boolean;
  onApply: (nextValue: string) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

const CHAR_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '-'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '_', '.', "'"],
];

const ACTION_ROW = ['SPACE', 'DEL', 'CLEAR', 'CANCEL', 'OK'] as const;

export const ControllerTextPad: React.FC<ControllerTextPadProps> = ({
  label,
  initialValue,
  maxLength,
  uppercase = false,
  onApply,
  onClose,
  subscribeNav,
}) => {
  const [draft, setDraft] = useState(initialValue.slice(0, maxLength));
  const [row, setRow] = useState(1);
  const [col, setCol] = useState(0);

  const appendChar = (ch: string) => {
    setDraft((prev) => {
      if (prev.length >= maxLength) return prev;
      const charToAdd = uppercase ? ch.toUpperCase() : ch;
      return prev + charToAdd;
    });
  };

  const triggerCell = (r: number, c: number) => {
    if (r < CHAR_ROWS.length) {
      const ch = CHAR_ROWS[r]?.[c];
      if (ch) appendChar(ch);
      return;
    }
    const action = ACTION_ROW[Math.min(c, ACTION_ROW.length - 1)];
    if (action === 'SPACE') {
      appendChar(' ');
    } else if (action === 'DEL') {
      setDraft((prev) => prev.slice(0, -1));
    } else if (action === 'CLEAR') {
      setDraft('');
    } else if (action === 'CANCEL') {
      onClose();
    } else if (action === 'OK') {
      onApply(uppercase ? draft.toUpperCase() : draft);
      onClose();
    }
  };

  useEffect(() => {
    const totalRows = CHAR_ROWS.length + 1;
    return subscribeNav((ev) => {
      if (ev === 'back' || ev === 'pause') {
        onClose();
        return;
      }
      if (ev === 'up') {
        setRow((r) => {
          const nextR = (r + totalRows - 1) % totalRows;
          if (nextR === CHAR_ROWS.length) {
            setCol((c) => Math.min(ACTION_ROW.length - 1, Math.floor(c / 2)));
          } else if (r === CHAR_ROWS.length) {
            setCol((c) => Math.min(CHAR_ROWS[nextR].length - 1, c * 2));
          }
          return nextR;
        });
      } else if (ev === 'down') {
        setRow((r) => {
          const nextR = (r + 1) % totalRows;
          if (nextR === CHAR_ROWS.length) {
            setCol((c) => Math.min(ACTION_ROW.length - 1, Math.floor(c / 2)));
          } else if (r === CHAR_ROWS.length) {
            setCol((c) => Math.min(CHAR_ROWS[nextR].length - 1, c * 2));
          }
          return nextR;
        });
      } else if (ev === 'left') {
        const len = row < CHAR_ROWS.length ? CHAR_ROWS[row].length : ACTION_ROW.length;
        setCol((c) => (c + len - 1) % len);
      } else if (ev === 'right') {
        const len = row < CHAR_ROWS.length ? CHAR_ROWS[row].length : ACTION_ROW.length;
        setCol((c) => (c + 1) % len);
      } else if (ev === 'confirm') {
        triggerCell(row, col);
      }
    });
  }, [subscribeNav, row, col, draft, uppercase, maxLength, onApply, onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-4 safe-pad">
      <div className="w-full max-w-md bg-[#080d14] border-2 border-sky-400/85 p-3.5 sm:p-5 font-mono text-slate-100 shadow-2xl space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-sky-300 truncate">
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close virtual keypad"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#0d1420] border border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2">
          <span className="text-sm font-bold tracking-wider text-white break-all min-h-[20px]">
            {draft}
            <span className="inline-block w-2 h-4 bg-sky-400 ml-0.5 align-middle animate-pulse" />
          </span>
          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
            {draft.length}/{maxLength}
          </span>
        </div>

        <div className="space-y-1.5">
          {CHAR_ROWS.map((chars, rIdx) => (
            <div key={rIdx} className="grid grid-cols-10 gap-1">
              {chars.map((ch, cIdx) => {
                const focused = row === rIdx && col === cIdx;
                return (
                  <button
                    key={ch}
                    type="button"
                    onMouseEnter={() => {
                      setRow(rIdx);
                      setCol(cIdx);
                    }}
                    onClick={() => triggerCell(rIdx, cIdx)}
                    className={`min-h-[38px] text-xs font-bold border transition-colors cursor-pointer ${
                      focused
                        ? 'bg-sky-600/45 border-sky-300 text-white ring-1 ring-white'
                        : 'bg-[#0d131d] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          ))}

          <div className="grid grid-cols-5 gap-1.5 pt-1">
            {ACTION_ROW.map((action, cIdx) => {
              const focused = row === CHAR_ROWS.length && col === cIdx;
              return (
                <button
                  key={action}
                  type="button"
                  onMouseEnter={() => {
                    setRow(CHAR_ROWS.length);
                    setCol(cIdx);
                  }}
                  onClick={() => triggerCell(CHAR_ROWS.length, cIdx)}
                  className={`min-h-[42px] text-[10px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                    action === 'OK'
                      ? focused
                        ? 'bg-emerald-600 border-white text-white ring-1 ring-white'
                        : 'bg-emerald-700/70 border-emerald-500 text-white'
                      : action === 'CANCEL'
                        ? focused
                          ? 'bg-red-900/80 border-white text-white ring-1 ring-white'
                          : 'bg-red-950/60 border-red-800 text-red-200'
                        : focused
                          ? 'bg-sky-600/45 border-sky-300 text-white ring-1 ring-white'
                          : 'bg-[#101724] border-slate-700 text-slate-200'
                  }`}
                >
                  {action === 'DEL' ? (
                    <>
                      <Delete className="w-3.5 h-3.5" />
                      DEL
                    </>
                  ) : (
                    action
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-[10px] text-center text-slate-400 tracking-wider">
          D-PAD / STICK MOVE · A TYPE / SELECT · B CANCEL
        </div>
      </div>
    </div>
  );
};
