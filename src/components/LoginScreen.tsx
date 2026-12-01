import { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { ArrowRight, KeyRound, Loader2, User } from 'lucide-react';
import type { UserAccount } from '../types';
import { startGoogleOneTap } from '../utils/googleAuth';
import { hashPin, normalizeUserId } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSheetsPanel';

interface LoginScreenProps {
  savedAccounts: UserAccount[];
  isGoogleSigningIn: boolean;
  isDetectingGas: boolean;
  onLoginSuccess: (account: UserAccount) => void;
  onGoogleLogin: () => Promise<void>;
  onGoogleOneTapSuccess: (user: FirebaseUser) => Promise<void>;
  onRemoveSavedAccount: (accountId: string) => void;
}

const ALLOWED_LOCAL_USERS = [
  { id: 'jimmy', name: 'Jimmy', firstName: 'Jimmy', initial: 'J', gradient: 'from-sky-500 to-emerald-500' },
  { id: 'shinta', name: 'Shinta', firstName: 'Shinta', initial: 'S', gradient: 'from-pink-500 to-rose-400' },
  { id: 'kiya', name: 'Kiya', firstName: 'Kiya', initial: 'K', gradient: 'from-violet-500 to-indigo-400' },
] as const;

const REQUIRED_LOCAL_PIN = '000888';

export function LoginScreen({
  isGoogleSigningIn,
  isDetectingGas,
  onLoginSuccess,
  onGoogleLogin,
  onGoogleOneTapSuccess,
}: LoginScreenProps) {
  const [nameInput, setNameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Trigger Google Identity Services (One Tap) while login screen is open
  useEffect(() => {
    const cancelOneTap = startGoogleOneTap((firebaseUser) => {
      void onGoogleOneTapSuccess(firebaseUser);
    });
    return cancelOneTap;
  }, [onGoogleOneTapSuccess]);

  const handlePinChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 6);
    setPinInput(digitsOnly);
    if (errorMsg) setErrorMsg(null);
  };

  const buildAllowedAccount = (preset: (typeof ALLOWED_LOCAL_USERS)[number]): UserAccount => ({
    id: normalizeUserId(preset.id),
    name: preset.name,
    firstName: preset.firstName,
    authMode: 'local',
    pinHash: hashPin(REQUIRED_LOCAL_PIN),
    lastLoginAt: new Date().toISOString(),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const matchedUser = ALLOWED_LOCAL_USERS.find(
      (u) => u.name.toLowerCase() === trimmedName.toLowerCase()
    );

    if (!matchedUser || pinInput !== REQUIRED_LOCAL_PIN) {
      setErrorMsg('Nama pengguna atau PIN salah.');
      return;
    }

    onLoginSuccess(buildAllowedAccount(matchedUser));
  };

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    try {
      await onGoogleLogin();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
      );
    }
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center px-4 py-10 overflow-x-hidden">
      {/* Bright Pastel Mesh Background */}
      <div className="mesh-canvas" aria-hidden="true">
        <div className="mesh-orb mesh-orb-1" />
        <div className="mesh-orb mesh-orb-2" />
        <div className="mesh-orb mesh-orb-3" />
        <div className="mesh-orb mesh-orb-4" />
      </div>

      <main className="relative z-10 w-full max-w-md space-y-5">
        <div className="text-center space-y-1.5 px-2">
          <h1 className="text-3xl font-bold tracking-tight text-slate-800">
            Takar
          </h1>
          <p className="text-sm text-slate-600">
            Pelacak Kalori Harian · 157+ Menu Indonesia
          </p>
        </div>

        {/* Light iOS Glass Login Card */}
        <section
          aria-label="Masuk ke Akun"
          className="ios-glass-strong rounded-[30px] p-6 sm:p-7"
        >
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight text-slate-800">
              Masuk dengan Akun Google
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Masuk sekali klik pakai email Google untuk sinkronisasi otomatis kalori, hidrasi, dan target harian.
            </p>
          </div>

          {isDetectingGas && (
            <div className="mb-4 rounded-2xl bg-sky-50/85 border border-sky-200/80 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-sky-800">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Mendeteksi sesi Google Apps Script secara otomatis...</span>
            </div>
          )}

          {/* 1. Primary: 1-Click Google Email Login */}
          <div className="mb-5">
            <GoogleSignInButton
              onClick={() => void handleGoogleClick()}
              disabled={isGoogleSigningIn}
              label={
                isGoogleSigningIn
                  ? 'Menghubungkan Google...'
                  : 'Masuk dengan Google (1x Klik)'
              }
            />
          </div>

          <div className="relative flex items-center justify-center my-5">
            <div className="w-full border-t border-slate-300/70" />
            <span className="px-3 text-[11px] font-medium text-slate-500 bg-transparent shrink-0">
              atau masuk manual (Nama &amp; PIN)
            </span>
            <div className="w-full border-t border-slate-300/70" />
          </div>

          {/* 2. Manual Nama & PIN Login */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Pengguna
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="login-name"
                  type="text"
                  autoComplete="username"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Masukkan nama pengguna"
                  className="w-full h-12 pl-10 pr-4 rounded-2xl ios-glass-input text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-pin"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                PIN / Password (6 digit)
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoComplete="current-password"
                  value={pinInput}
                  onChange={(e) => handlePinChange(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-12 pl-10 pr-4 rounded-2xl ios-glass-input font-mono-num text-base tracking-[0.35em] text-slate-800 placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                />
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-600 bg-rose-50/80 border border-rose-200/80 rounded-xl px-3 py-2"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-slate-900/15 active:scale-[0.97] transition-all ios-transition"
            >
              <span>Masuk dengan Nama &amp; PIN</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
