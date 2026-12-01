import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

const workspaceProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => {
  workspaceProvider.addScope(scope);
});

const basicProvider = new GoogleAuthProvider();
basicProvider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

interface GoogleWindow extends Window {
  google?: {
    accounts?: {
      id?: {
        initialize: (config: {
          client_id: string;
          callback: (response: { credential?: string }) => void;
          auto_select?: boolean;
          cancel_on_tap_outside?: boolean;
          use_fedcm_for_prompt?: boolean;
        }) => void;
        prompt: () => void;
        cancel: () => void;
      };
    };
    script?: {
      run?: {
        withSuccessHandler: (cb: (res: AppsScriptUserInfo | null) => void) => {
          withFailureHandler: (errCb: () => void) => {
            getCurrentGoogleUser?: () => void;
          };
        };
      };
    };
  };
}

export interface AppsScriptUserInfo {
  email: string;
  name: string;
  firstName?: string;
  photoURL?: string;
  isAdmin?: boolean;
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthNeeded?: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthNeeded?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthNeeded?.(null);
    }
  });
}

/**
 * Automatically detects an active Google session when hosted inside Google Apps Script.
 */
export function detectAppsScriptSession(): Promise<AppsScriptUserInfo | null> {
  return new Promise((resolve) => {
    const win = window as GoogleWindow;
    const runner = win.google?.script?.run;
    if (!runner) {
      resolve(null);
      return;
    }

    const timer = window.setTimeout(() => resolve(null), 2500);
    try {
      const chain = runner
        .withSuccessHandler((res) => {
          window.clearTimeout(timer);
          if (res && typeof res.email === 'string' && res.email.includes('@')) {
            resolve(res);
          } else {
            resolve(null);
          }
        })
        .withFailureHandler(() => {
          window.clearTimeout(timer);
          resolve(null);
        });

      if (typeof chain.getCurrentGoogleUser === 'function') {
        chain.getCurrentGoogleUser();
      } else {
        window.clearTimeout(timer);
        resolve(null);
      }
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

/**
 * Checks whether Google One Tap / FedCM is permitted in the current browsing context.
 * Embedded iframes without `allow="identity-credentials-get"` reject FedCM with NotAllowedError.
 */
function canRunGoogleOneTap(): boolean {
  try {
    if (window.self !== window.top) {
      return false;
    }
    const doc = document as Document & {
      featurePolicy?: { allowsFeature?: (feature: string) => boolean };
      permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
    };
    const policy = doc.permissionsPolicy || doc.featurePolicy;
    if (policy && typeof policy.allowsFeature === 'function') {
      return policy.allowsFeature('identity-credentials-get');
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Initializes Google Identity Services (One Tap) on the Login screen when permitted.
 * Exchanges GIS ID token into Firebase Auth via signInWithCredential.
 */
export function startGoogleOneTap(onUserSignedIn: (user: User) => void): () => void {
  const clientId = firebaseConfig.oAuthClientId;
  if (!clientId || !canRunGoogleOneTap()) return () => {};

  let cancelled = false;
  let attempts = 0;

  const tryInit = () => {
    if (cancelled) return;
    const win = window as GoogleWindow;
    const gis = win.google?.accounts?.id;
    if (!gis) {
      if (attempts < 10) {
        attempts += 1;
        window.setTimeout(tryInit, 400);
      }
      return;
    }

    try {
      gis.initialize({
        client_id: clientId,
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
        callback: async (response) => {
          if (cancelled || !response?.credential) return;
          try {
            isSigningIn = true;
            const credential = GoogleAuthProvider.credential(response.credential);
            const result = await signInWithCredential(auth, credential);
            onUserSignedIn(result.user);
          } catch (err) {
            console.warn('Google One Tap fallback needed:', err);
          } finally {
            isSigningIn = false;
          }
        },
      });
      gis.prompt();
    } catch {
      // Silently ignore One Tap suppression in restricted iframes
    }
  };

  tryInit();

  return () => {
    cancelled = true;
    const win = window as GoogleWindow;
    try {
      win.google?.accounts?.id?.cancel();
    } catch {
      // ignore
    }
  };
}

/**
 * 1-Click Google Sign-In via Firebase OAuth 2.0 popup.
 * Requests Workspace Drive & Sheets scopes when `includeWorkspaceScopes` is true.
 */
export async function googleSignIn(
  includeWorkspaceScopes = false
): Promise<{ user: User; accessToken: string | null }> {
  try {
    isSigningIn = true;
    const provider = includeWorkspaceScopes ? workspaceProvider : basicProvider;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (includeWorkspaceScopes) {
      if (!credential?.accessToken) {
        throw new Error('Gagal mendapatkan token akses Google. Silakan coba masuk kembali.');
      }
      cachedAccessToken = credential.accessToken;
    } else {
      cachedAccessToken = credential?.accessToken ?? null;
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
