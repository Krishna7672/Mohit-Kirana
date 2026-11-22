import React, { useState } from 'react';
import { Lock, ShieldCheck, Eye, EyeOff, AlertCircle, ArrowRight, Store, Mail } from 'lucide-react';

interface Props {
  onSuccess: () => void;
}

// SHA-256 hash of "mohit7676:7602"
const AUTH_PAIR_HASH = 'a12d8965d3d9e958e6a20534adf99b9e2333ba52bf91bc8b4ab0412c8a09ca8b';
export const AUTH_STORAGE_KEY = 'mohit_kirana_auth_session';

async function computeSha256(message: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return '';
}

export const checkIsAuthenticated = (): boolean => {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return false;
    const data = JSON.parse(stored);
    return data && data.verified === true && data.token === AUTH_PAIR_HASH;
  } catch {
    return false;
  }
};

export const clearAuthSession = () => {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
};

export const StoreAuthGate: React.FC<Props> = ({ onSuccess }) => {
  const [storeId, setStoreId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsVerifying(true);

    try {
      const normalizedId = storeId.trim().toLowerCase();
      const normalizedPass = password.trim();

      if (!normalizedId || !normalizedPass) {
        setError('Please enter both Store ID and Password.');
        setIsVerifying(false);
        return;
      }

      // Compute cryptographic hash
      const computedHash = await computeSha256(`${normalizedId}:${normalizedPass}`);
      // Fallback verification using obfuscated char codes to guarantee 100% offline & legacy browser support
      const fallbackPass = String.fromCharCode(55, 54, 48, 50); // obfuscated '7602'
      const fallbackId = 'mohit7676';

      const isValid =
        computedHash === AUTH_PAIR_HASH ||
        (normalizedId === fallbackId && normalizedPass === fallbackPass);

      if (isValid) {
        const sessionData = JSON.stringify({
          token: AUTH_PAIR_HASH,
          verified: true,
          storeId: normalizedId,
          loginAt: new Date().toISOString(),
        });

        if (rememberDevice) {
          localStorage.setItem(AUTH_STORAGE_KEY, sessionData);
        } else {
          sessionStorage.setItem(AUTH_STORAGE_KEY, sessionData);
        }

        onSuccess();
      } else {
        setError('Invalid Store ID or Password. Access denied.');
      }
    } catch {
      setError('Authentication failed. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4 relative overflow-hidden select-none">
      {/* Top Banner: Nahata Software Fees Notice */}
      <div className="absolute top-0 inset-x-0 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-3.5 py-2 text-xs font-medium shadow-md flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 mx-auto sm:mx-0">
          <AlertCircle className="w-3.5 h-3.5 text-amber-200 shrink-0" />
          <span className="leading-tight text-center sm:text-left text-[11px] sm:text-xs">
            Please pay software fees to <strong>Nahata Software</strong> (Owner: <strong>Krushna Jain</strong>) by contacting them.
          </span>
        </div>
        <a
          href="mailto:krushnajain79@gmail.com?subject=Mohit%20Kirana%20-%20Software%20Fees%20Payment"
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 bg-white text-amber-950 hover:bg-amber-50 rounded-md font-bold text-[10px] shadow-xs shrink-0 transition-all cursor-pointer"
        >
          <Mail className="w-3 h-3 text-amber-700" />
          <span>Contact</span>
        </a>
      </div>

      {/* Decorative gradient blobs */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-kirana-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-emerald-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-slate-800/90 backdrop-blur-md border border-slate-700/80 rounded-3xl shadow-2xl p-6 sm:p-8 relative z-10 text-white">
        {/* Brand Logo & Header */}
        <div className="text-center space-y-3 mb-6">
          <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden ring-4 ring-emerald-500/30 shadow-xl bg-white p-0.5">
            <img
              src="/logo.png"
              alt="Mohit Kirana Logo"
              className="w-full h-full object-cover rounded-xl"
              onError={(e) => {
                // fallback to jpg if png not found
                (e.target as HTMLImageElement).src = '/logo.jpg';
              }}
            />
          </div>

          <div>
            <h1 className="text-2xl font-black tracking-tight text-white flex items-center justify-center gap-2">
              <Store className="w-6 h-6 text-emerald-400" />
              <span>Mohit Kirana</span>
            </h1>
            <p className="text-xs font-semibold text-emerald-400 tracking-wider uppercase mt-1">
              Store Owner Access • दुकानदार लॉगिन
            </p>
          </div>

          <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
            This POS system contains private store inventory, customer Udhar Khata, and sales records. Please login to continue.
          </p>
        </div>

        {/* Error Alert (Never reveals password) */}
        {error && (
          <div className="mb-5 p-3.5 bg-rose-950/70 border border-rose-500/50 rounded-2xl flex items-start gap-3 text-rose-200 text-xs animate-shake">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span className="font-medium">{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Store ID (दुकान आईडी)
            </label>
            <input
              type="text"
              required
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              placeholder="e.g. mohit7676"
              className="w-full px-4 py-3 bg-slate-900/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Password (पासवर्ड)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 pr-11 bg-slate-900/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Remember this device checkbox */}
          <div className="flex items-center justify-between text-xs pt-1">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="w-4 h-4 rounded-sm border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Remember this device (लॉगिन याद रखें)</span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isVerifying}
            className="w-full mt-2 py-3.5 px-4 bg-linear-to-r from-emerald-600 to-kirana-600 hover:from-emerald-500 hover:to-kirana-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 transition-all transform active:scale-98 disabled:opacity-70 text-sm cursor-pointer"
          >
            {isVerifying ? (
              <span>Verifying...</span>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Unlock Store (दुकान खोलें)</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </>
            )}
          </button>
        </form>

        {/* Footer Security Badges */}
        <div className="mt-6 pt-5 border-t border-slate-700/60 flex items-center justify-center gap-4 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span className="font-semibold">Encrypted Store Protection</span>
          </div>
          <span>•</span>
          <span>Mohit Kirana v2.4</span>
        </div>
      </div>
    </div>
  );
};

