import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { ADMIN_EMAIL, auth } from '../firebase';
import { googleSignIn } from '../utils/googleAuth';
import { extractFirstName } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSheetsPanel';

interface BridgeUserPayload {
  email: string;
  name: string;
  firstName: string;
  photoURL: string;
  isAdmin: boolean;
}

function toBridgePayload(user: User): BridgeUserPayload {
  const email = user.email ?? '';
  const name = user.displayName || email.split('@')[0] || 'Pengguna';
  return {
    email,
    name,
    firstName: extractFirstName(name, email),
    photoURL: user.photoURL || '',
    isAdmin: email.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  };
}

export function GasAuthBridge() {
  const [existingUser, setExistingUser] = useState<User | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [doneUser, setDoneUser] = useState<BridgeUserPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setExistingUser(u);
      setIsChecking(false);
    });
    return unsub;
  }, []);

  const sendUserToOpener = (payload: BridgeUserPayload) => {
    setDoneUser(payload);
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'TAKAR_GAS_AUTH', user: payload }, '*');
      }
    } catch {
      // Cross-origin opener handled safely
    }
    window.setTimeout(() => {
      try {
        window.close();
      } catch {
        // Ignore if browser blocks programmatic close
      }
    }, 650);
  };

  const handleChooseGoogleAccount = async () => {
    setErrorMsg(null);
    setIsSigningIn(true);
    try {
      const { user } = await googleSignIn(false);
      sendUserToOpener(toBridgePayload(user));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memilih akun Google. Silakan coba klik tombol kembali.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleContinueExisting = () => {
    if (!existingUser) return;
    sendUserToOpener(toBridgePayload(existingUser));
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center px-4 py-8 overflow-hidden">
      <div className="mesh-canvas" aria-hidden="true">
        <div className="mesh-orb mesh-orb-1" />
        <div className="mesh-orb mesh-orb-2" />
        <div className="mesh-orb mesh-orb-3" />
        <div className="mesh-orb mesh-orb-4" />
      </div>

      <main className="relative z-10 w-full max-w-sm ios-glass-strong rounded-[30px] p-6 sm:p-7 space-y-5 text-center">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Takar</h1>
          <p className="text-xs text-slate-600">
            Pilih Akun Google untuk masuk otomatis tanpa mengetik
          </p>
        </div>

        {doneUser ? (
          <div className="py-4 space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Halo, {doneUser.firstName}!
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{doneUser.email}</p>
            </div>
            <p className="text-[11px] text-emerald-700 font-medium">
              Berhasil masuk. Menutup jendela...
            </p>
          </div>
        ) : isChecking ? (
          <div className="py-6 flex flex-col items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
            <span>Memeriksa sesi Google Anda...</span>
          </div>
        ) : (
          <div className="space-y-3">
            {existingUser && existingUser.email && (
              <button
                type="button"
                onClick={handleContinueExisting}
                disabled={isSigningIn}
                className="w-full p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-md flex items-center gap-3 text-left active:scale-[0.98] transition-all"
              >
                {existingUser.photoURL ? (
                  <img
                    src={existingUser.photoURL}
                    alt={existingUser.displayName || 'Google'}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {(existingUser.displayName || existingUser.email)[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    Lanjutkan sebagai {extractFirstName(existingUser.displayName || '', existingUser.email)}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{existingUser.email}</div>
                </div>
              </button>
            )}

            <GoogleSignInButton
              onClick={() => void handleChooseGoogleAccount()}
              disabled={isSigningIn}
              label={
                isSigningIn
                  ? 'Membuka pilihan akun Google...'
                  : existingUser
                    ? 'Pilih Akun Google Lain'
                    : 'Masuk dengan Google (1x Klik)'
              }
            />

            {errorMsg && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50/90 border border-rose-200 rounded-xl px-3 py-2 text-left">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
