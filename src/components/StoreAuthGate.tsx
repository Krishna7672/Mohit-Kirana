import React, { useState } from 'react';
import { safeStorage } from '../utils/storage';
import { signInOwnerToSupabase } from '../db/supabaseSync';
import { AppLogo } from './AppLogo';

interface Props {
  onSuccess: () => void;
}

// SHA-256 hash of "mohit7676:7602"
const AUTH_PAIR_HASH = 'a12d8965d3d9e958e6a20534adf99b9e2333ba52bf91bc8b4ab0412c8a09ca8b';
export const AUTH_STORAGE_KEY = 'mohit_kirana_auth_session';

// Pure-JS SHA-256 fallback when WebCrypto subtle is unavailable (e.g. local HTTP LAN access)
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const utf8 = unescape(encodeURIComponent(ascii));
  const asciiBitLength = utf8.length * 8;
  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = true;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  const padded = utf8 + '\x80';
  const paddingZeroes = (64 - ((padded.length + 8) % 64)) % 64;
  const full = padded + '\x00'.repeat(paddingZeroes);
  for (let i = 0; i < full.length; i += 4) {
    words.push(
      (full.charCodeAt(i) << 24) |
      (full.charCodeAt(i + 1) << 16) |
      (full.charCodeAt(i + 2) << 8) |
      full.charCodeAt(i + 3)
    );
  }
  words.push((asciiBitLength / maxWord) | 0);
  words.push(asciiBitLength | 0);
  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      if (i >= 16) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
        const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      const a = hash[0], b = hash[1], c = hash[2];
      const e = hash[4], f = hash[5], g = hash[6], h = hash[7];
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[i] + w[i]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function computeSha256(message: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(message);
}

export const checkIsAuthenticated = (): boolean => {
  try {
    const stored = safeStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return false;
    const data = JSON.parse(stored);
    return (
      data &&
      data.verified === true &&
      (data.token === AUTH_PAIR_HASH || data.mode === 'supabase_auth')
    );
  } catch {
    return false;
  }
};

export const clearAuthSession = () => {
  try {
    safeStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {}
};

export const StoreAuthGate: React.FC<Props> = ({ onSuccess }) => {
  const [storeId, setStoreId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [showContactModal, setShowContactModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedUntil > Date.now()) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
      setError(`Too many failed attempts. Please wait ${secs} seconds.`);
      return;
    }
    setError(null);
    setIsVerifying(true);

    try {
      const normalizedId = storeId.trim().toLowerCase();
      const normalizedPass = password.trim();

      if (!normalizedId || !normalizedPass) {
        setError('Please enter both Store ID / Email and Password.');
        setIsVerifying(false);
        return;
      }

      let isValid = false;
      let authMode: 'store_id' | 'supabase_auth' = 'store_id';

      // Support Supabase Owner Email login directly (for locked RLS mode) OR classic Store ID
      if (normalizedId.includes('@')) {
        const sbRes = await signInOwnerToSupabase(normalizedId, normalizedPass);
        if (sbRes.success) {
          isValid = true;
          authMode = 'supabase_auth';
        } else {
          setError(sbRes.message);
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= 5) {
            setLockedUntil(Date.now() + 15000);
          }
          setIsVerifying(false);
          return;
        }
      } else {
        // Compute cryptographic SHA-256 hash (with pure-JS fallback for HTTP LAN)
        const computedHash = await computeSha256(`${normalizedId}:${normalizedPass}`);
        isValid = computedHash === AUTH_PAIR_HASH;
      }

      if (isValid) {
        setFailedAttempts(0);
        setLockedUntil(0);
        if (rememberDevice) {
          const sessionData = JSON.stringify({
            token: authMode === 'supabase_auth' ? 'supabase_auth_verified' : AUTH_PAIR_HASH,
            mode: authMode,
            verified: true,
            storeId: normalizedId,
            loginAt: new Date().toISOString(),
          });
          try {
            safeStorage.setItem(AUTH_STORAGE_KEY, sessionData);
          } catch {}
        }
        onSuccess();
      } else {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setLockedUntil(Date.now() + 15000);
          setError('Too many failed attempts. Locked for 15 seconds.');
        } else {
          setError('Invalid Store ID or Password. Access denied.');
        }
      }
    } catch {
      setError('Authentication failed. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="screen-view flex flex-col min-h-screen w-full bg-[#faf8ff] text-[#131b2e] select-none font-sans">
      {/* Top Notice Banner: Nahata Software Fees Notice */}
      <aside className="w-full bg-[#ffdcc3] text-[#2f1500] px-4 py-2.5 shadow-xs relative z-30">
        <div className="max-w-xl mx-auto flex items-start gap-2.5">
          <div className="p-1 rounded-full bg-[#2f1500]/10 text-[#2f1500] shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[18px] block">warning</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <span className="font-bold text-xs tracking-tight text-[#2f1500]">
                Notice / सूचना
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#6e3900] text-[#ff9e47]">
                Attention
              </span>
            </div>
            <p className="text-[11px] text-[#6e3900] leading-tight">
              Please pay the software fees to our company <strong>Nahata Software</strong> (Owner: <strong>Krushna Jain</strong>) by contacting them.
            </p>
            <div className="mt-1.5">
              <button
                type="button"
                onClick={() => setShowContactModal(true)}
                className="inline-flex items-center gap-1 text-[11px] text-[#2f1500] font-bold bg-white/80 hover:bg-white px-2.5 py-0.5 transition-colors shadow-xs rounded-full cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px]">phone_in_talk</span>
                <span>Contact Owner</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Login Screen Container */}
      <main className="flex-1 w-full px-4 py-6 flex flex-col justify-center items-center">
        <div className="w-full max-w-md bg-white text-[#131b2e] rounded-3xl shadow-xl p-6 sm:p-8 relative overflow-hidden border border-[#c0c9c0]/40">
          <div className="text-center relative z-10 flex flex-col items-center">
            {/* Store Logo with Verified Badge */}
            <div className="relative w-20 h-20 mb-3 p-1 rounded-2xl bg-gradient-to-b from-[#95d4ac]/30 to-[#eaedff]/30 border border-[#c0c9c0]/30 shadow-lg flex items-center justify-center">
              <AppLogo className="w-full h-full object-cover rounded-xl shadow-xs" />
              <div className="absolute -bottom-1 -right-1 bg-[#006c49] text-white w-6 h-6 rounded-full flex items-center justify-center shadow-md">
                <span className="material-symbols-outlined text-[13px] fill-icon">verified_user</span>
              </div>
            </div>

            <h2 className="text-2xl font-black tracking-tight text-[#003820] mb-0.5">
              Mohit Kirana
            </h2>
            <p className="text-xs font-bold tracking-wider text-[#006c49] uppercase">
              STORE OWNER ACCESS • दुकानदार लॉगिन
            </p>

            <div className="mt-3.5 w-full bg-[#f2f3ff] text-left border border-[#c0c9c0]/30 flex items-start gap-2 rounded-2xl px-3.5 py-2.5">
              <span className="material-symbols-outlined text-[18px] text-[#006c49] shrink-0 mt-0.5">info</span>
              <p className="text-[11px] text-[#404942] leading-snug">
                This POS system contains private store inventory, customer Udhar Khata, and sales records. Please login to continue.
              </p>
            </div>
          </div>

          {/* Error Notice */}
          {error && (
            <div className="mt-4 p-3 bg-[#ffdad6] border border-[#ba1a1a]/30 rounded-2xl flex items-center gap-2 text-[#93000a] text-xs font-bold">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form className="mt-5 space-y-4 relative z-10" onSubmit={handleSubmit}>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#131b2e] flex items-center gap-1.5" htmlFor="store-id">
                  <span>Store ID / Owner Email</span>
                  <span className="text-[#404942] font-normal">(दुकान आईडी)</span>
                </label>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0f5132] text-[#84c39b] font-bold">
                  Verified Outlet
                </span>
              </div>
              <div className="relative flex items-center">
                <div className="absolute left-3 text-[#006c49] pointer-events-none flex items-center">
                  <span className="material-symbols-outlined text-[20px]">storefront</span>
                </div>
                <input
                  id="store-id"
                  type="text"
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                  placeholder="Store ID or Supabase Email"
                  autoComplete="username"
                  className="w-full bg-[#f2f3ff] border border-[#c0c9c0]/50 pl-10 pr-4 py-2.5 text-[#131b2e] font-semibold text-sm focus:outline-none focus:border-[#006c49] rounded-full"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#131b2e] flex items-center gap-1.5" htmlFor="owner-pass">
                  <span>Owner PIN / Password</span>
                  <span className="text-[#404942] font-normal">(पासवर्ड)</span>
                </label>
              </div>
              <div className="relative flex items-center">
                <div className="absolute left-3 text-[#707971] pointer-events-none flex items-center">
                  <span className="material-symbols-outlined text-[20px]">key</span>
                </div>
                <input
                  id="owner-pass"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter PIN / Password (पासवर्ड दर्ज करें)"
                  autoComplete="current-password"
                  className="w-full bg-white border border-[#c0c9c0]/50 pl-10 pr-11 py-2.5 text-[#131b2e] font-bold text-sm tracking-widest placeholder:text-[#c0c9c0] focus:outline-none focus:ring-2 focus:ring-[#006c49] focus:border-transparent transition-all rounded-full"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle Password Visibility"
                  className="absolute right-2.5 p-1 rounded text-[#707971] hover:text-[#131b2e] transition-colors focus:outline-none cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="w-4 h-4 rounded text-[#006c49] focus:ring-[#006c49] cursor-pointer"
                />
                <span className="text-xs text-[#404942]">
                  Remember this device (लॉगिन याद रखें)
                </span>
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isVerifying}
                className="w-full group overflow-hidden bg-gradient-to-r from-[#006c49] to-[#0f5132] hover:from-[#005236] hover:to-[#003820] text-white py-3 px-4 shadow-[0_4px_16px_rgba(0,108,73,0.35)] active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 font-bold rounded-full text-sm cursor-pointer disabled:opacity-70"
              >
                <span className="material-symbols-outlined text-[20px] fill-icon">lock</span>
                <span>{isVerifying ? 'Verifying...' : 'Unlock Store (दुकान खोलें)'}</span>
                <span className="transition-transform group-hover:translate-x-1 font-bold">➔</span>
              </button>
            </div>
          </form>
        </div>

        <div className="mt-6 text-center px-2">
          <div className="inline-flex items-center justify-center gap-1.5 text-[#404942] text-xs font-semibold">
            <span className="material-symbols-outlined text-[15px] text-[#006c49] fill-icon">security</span>
            <span>256-Bit Encrypted Store Protection • Mohit Kirana v2.4 Offline Engine</span>
          </div>
          <p className="text-[11px] text-[#707971] mt-1">
            Licensed to Mohit Kirana, Station Road Branch. POS Hardware UUID: MK-POS-7676-A
          </p>
          <div className="mt-3">
            <a
              href="#/customer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-[#003820] border border-[#c0c9c0]/60 text-[11px] font-bold shadow-xs transition-all"
            >
              <span className="material-symbols-outlined text-[14px] text-[#006c49]">receipt_long</span>
              <span>Customer Portal? Apne Bills &amp; Udhaar Dekhein →</span>
            </a>
          </div>
        </div>
      </main>

      {/* Nahata Software Contact Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-[#131b2e] border border-[#c0c9c0]/40">
            <div className="flex items-center justify-between pb-3 border-b border-[#c0c9c0]/30">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-[#6e3900]">support_agent</span>
                <h3 className="font-bold text-base text-[#003820]">Nahata Software</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-2xl bg-[#ffdcc3]/50 text-[#2f1500] border border-[#ffb77d]/40">
                <p className="font-bold">Software Development &amp; Licensing Support</p>
                <p className="text-[11px] text-[#6e3900] mt-0.5">
                  Owner: <strong>Krushna Jain</strong>
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <a
                  href="mailto:krushnajain79@gmail.com?subject=Mohit%20Kirana%20-%20Software%20Fees%20Payment"
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#006c49] hover:bg-[#005236] text-white font-bold transition-all shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">mail</span>
                  <span>Email: krushnajain79@gmail.com</span>
                </a>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="text-xs text-slate-500 font-bold hover:text-slate-800 cursor-pointer"
              >
                Close (बंद करें)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
