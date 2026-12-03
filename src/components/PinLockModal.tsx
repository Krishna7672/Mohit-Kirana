import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Delete, ArrowRight } from 'lucide-react';

interface Props {
  isLocked: boolean;
  correctPin: string;
  shopName: string;
  onUnlock: () => void;
}

export const PinLockModal: React.FC<Props> = ({
  isLocked,
  correctPin,
  shopName,
  onUnlock,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);

  useEffect(() => {
    if (!isLocked) {
      setPinInput('');
      setErrorMsg(null);
      setFailedAttempts(0);
      setLockedUntil(0);
    }
  }, [isLocked]);

  const recordFailedAttempt = useCallback(() => {
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    if (nextAttempts >= 5) {
      setLockedUntil(Date.now() + 15000);
      setErrorMsg('Too many wrong PIN attempts. Wait 15 seconds.');
    } else {
      setErrorMsg('Incorrect PIN. Please try again.');
    }
    setPinInput('');
  }, [failedAttempts]);

  const handleDigit = useCallback((digit: string) => {
    if (lockedUntil > Date.now()) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
      setErrorMsg(`Too many wrong PIN attempts. Wait ${secs}s.`);
      return;
    }
    setErrorMsg(null);
    setPinInput((prev) => {
      if (prev.length >= 6) return prev;
      const next = prev + digit;
      if (next === correctPin) {
        setTimeout(() => {
          setPinInput('');
          setFailedAttempts(0);
          setLockedUntil(0);
          onUnlock();
        }, 0);
        return '';
      }
      if (next.length >= correctPin.length) {
        setTimeout(() => recordFailedAttempt(), 120);
      }
      return next;
    });
  }, [correctPin, lockedUntil, onUnlock, recordFailedAttempt]);

  const handleDelete = useCallback(() => {
    setPinInput((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  }, []);

  const handleManualSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (lockedUntil > Date.now()) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
      setErrorMsg(`Too many wrong PIN attempts. Wait ${secs}s.`);
      return;
    }
    if (pinInput === correctPin) {
      setPinInput('');
      setErrorMsg(null);
      setFailedAttempts(0);
      setLockedUntil(0);
      onUnlock();
    } else {
      recordFailedAttempt();
    }
  }, [correctPin, lockedUntil, onUnlock, pinInput, recordFailedAttempt]);

  useEffect(() => {
    if (!isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleDelete();
      } else if (e.key === 'Enter') {
        handleManualSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, handleDigit, handleDelete, handleManualSubmit]);

  if (!isLocked) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-sm w-full p-8 border border-slate-200 dark:border-slate-800 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-kirana-600 to-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-kirana-600/30 mb-3">
          <Lock className="w-6 h-6" />
        </div>

        <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">
          {shopName || 'Mohit Kirana'}
        </h3>
        <p className="text-xs text-slate-500 mb-6">Enter Owner PIN to unlock POS counter</p>

        {/* PIN Dots Indicator */}
        <div className="flex justify-center gap-3 mb-6">
          {Array.from({ length: Math.max(4, correctPin.length) }).map((_, idx) => (
            <div
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border transition-all ${
                idx < pinInput.length
                  ? 'bg-kirana-600 border-kirana-600 scale-110'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <p className="text-xs text-red-600 font-bold mb-4 animate-bounce">
            {errorMsg}
          </p>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 max-w-[240px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigit(num)}
              className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-extrabold text-xl shadow-sm transition-all active:scale-95 flex items-center justify-center mx-auto"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            onClick={handleDelete}
            className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-500 font-bold text-sm transition-all flex items-center justify-center mx-auto"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-white font-extrabold text-xl shadow-sm transition-all active:scale-95 flex items-center justify-center mx-auto"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleManualSubmit}
            className="w-16 h-16 rounded-2xl bg-kirana-700 hover:bg-kirana-800 text-white font-bold transition-all shadow-md flex items-center justify-center mx-auto"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
