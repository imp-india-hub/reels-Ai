import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, firebaseApp } from './firebase';

export const SCOPES = [
  'https://www.googleapis.com/auth/youtube',
  'https://www.googleapis.com/auth/youtube.upload',
];

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            login_hint?: string;
            include_granted_scopes?: boolean;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
        };
      };
    };
  }
}

function createGoogleProvider(
  promptMode?: 'select_account' | 'consent select_account'
): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  if (promptMode) {
    provider.setCustomParameters({
      prompt: promptMode,
    });
  }
  return provider;
}

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
const sessionTokens = new Set<string>();
const channelTokenMap = new Map<string, string>();
let gisLoadPromise: Promise<void> | null = null;

function registerToken(token: string | null | undefined): void {
  if (!token || !token.trim()) return;
  sessionTokens.add(token.trim());
}

export function registerChannelTokens(
  token: string,
  youtubeChannelIds: string[]
): void {
  const clean = token.trim();
  if (!clean) return;
  sessionTokens.add(clean);
  for (const id of youtubeChannelIds) {
    if (id && id.trim()) {
      channelTokenMap.set(id.trim(), clean);
    }
  }
}

export function getAllAccessTokens(): string[] {
  const out: string[] = [];
  if (cachedAccessToken) out.push(cachedAccessToken);
  for (const t of sessionTokens) {
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export function getAccessTokenForChannel(
  youtubeChannelId?: string | null
): string | null {
  if (youtubeChannelId) {
    const mapped = channelTokenMap.get(youtubeChannelId.trim());
    if (mapped) return mapped;
  }
  return cachedAccessToken || getAllAccessTokens()[0] || null;
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      sessionTokens.clear();
      channelTokenMap.clear();
      onAuthFailure?.(null);
    }
  });
};

function formatGoogleAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return new Error(
      `This domain (${host || 'current preview host'}) is not in Firebase Authorized Domains. Add it under Firebase Console → Authentication → Settings → Authorized domains, or test login on your production domain.`
    );
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      'Google sign-in popup was blocked by your browser or embedded preview. Use "Open login in a new tab" below or allow popups for this site.'
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error(
      'Google sign-in popup was closed before finishing. On Google\'s warning screen, click "Go to ... (unsafe)" instead of "Back to safety" to continue.'
    );
  }
  if (code === 'auth/network-request-failed') {
    return new Error(
      'Network error while contacting Google sign-in. Check your connection or open the Studio login page in a new tab.'
    );
  }
  if (err instanceof Error) return err;
  return new Error('Google sign-in failed or was cancelled.');
}

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    // Do not force prompt='consent' on every login — reusing the browser's
    // already-approved Google session prevents repeated consent screens and OTP prompts.
    const provider = createGoogleProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google authorization completed, but no YouTube access token was returned. Please try again and approve the requested YouTube permissions.'
      );
    }
    cachedAccessToken = credential.accessToken;
    registerToken(credential.accessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw formatGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

function loadGoogleIdentityServices(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required.'));
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Identity Services.')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services.'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export function preloadGoogleIdentityServices(): void {
  if (typeof window === 'undefined') return;
  void loadGoogleIdentityServices().catch(() => {});
}

if (typeof window !== 'undefined') {
  preloadGoogleIdentityServices();
}

function openGisTokenPopup(
  clientId: string,
  options?: {
    loginHint?: string;
    prompt?: string;
  }
): Promise<string> {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    return Promise.reject(new Error('Google OAuth token client unavailable.'));
  }

  const promptMode = options?.prompt || 'select_account';
  const hintEmail = options?.loginHint?.trim() || undefined;

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES.join(' '),
      prompt: promptMode,
      ...(hintEmail ? { login_hint: hintEmail } : {}),
      include_granted_scopes: false,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          const code = resp.error || 'access_denied';
          const err = new Error(
            resp.error_description || `Google OAuth failed (${code}).`
          ) as Error & { gisCode?: string };
          err.gisCode = code;
          finish(() => reject(err));
          return;
        }
        finish(() => resolve(resp.access_token as string));
      },
      error_callback: (err) => {
        const wrapped = new Error(
          err?.message || 'Google Brand Account / channel selector closed or blocked.'
        ) as Error & { gisType?: string };
        wrapped.gisType = err?.type;
        finish(() => reject(wrapped));
      },
    });

    client.requestAccessToken({
      prompt: promptMode,
      ...(hintEmail ? { hint: hintEmail } : {}),
    });
  });
}

function requestGisYouTubeToken(options?: {
  loginHint?: string;
  prompt?: string;
}): Promise<string> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    return Promise.reject(
      new Error('OAuth Client ID is missing in Firebase configuration.')
    );
  }
  // Launch synchronously inside the user's click event whenever GIS is already loaded
  // so browsers do not block Google's Brand Account selector popup.
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return openGisTokenPopup(clientId, options);
  }
  return loadGoogleIdentityServices().then(() =>
    openGisTokenPopup(clientId, options)
  );
}

async function requestSecondaryFirebaseYouTubeToken(): Promise<string> {
  const connectorName = 'yt-channel-oauth-connector';
  const existing = getApps().find((a) => a.name === connectorName);
  const secondaryApp = existing || initializeApp(firebaseApp.options, connectorName);
  const secondaryAuth = getAuth(secondaryApp);
  await setPersistence(secondaryAuth, inMemoryPersistence);
  const result = await signInWithPopup(
    secondaryAuth,
    createGoogleProvider('select_account')
  );
  const credential = GoogleAuthProvider.credentialFromResult(result);
  await secondaryAuth.signOut().catch(() => {});
  if (!credential?.accessToken) {
    throw new Error(
      'Google authorization completed, but no YouTube access token was returned.'
    );
  }
  return credential.accessToken;
}

/**
 * Authorizes a Brand Account or YouTube channel on the current Google account
 * via Google Identity Services (pure YouTube scopes, NO openid) so Google does
 * not ask to re-login via Firebase and can present Brand Account selection.
 */
export const connectManagedYouTubeChannel = async (options?: {
  loginHint?: string | null;
}): Promise<{
  accessToken: string;
  method: 'gis';
}> => {
  try {
    // GIS defaults to account selection and requires prompt='consent' to force
    // Google's secondary Brand Account / channel picker when scopes were already approved.
    const token = await requestGisYouTubeToken({
      prompt: 'consent',
      ...(options?.loginHint?.trim()
        ? { loginHint: options.loginHint.trim() }
        : {}),
    });
    registerToken(token);
    if (!cachedAccessToken) cachedAccessToken = token;
    return { accessToken: token, method: 'gis' };
  } catch (gisErr) {
    const gisType =
      typeof gisErr === 'object' && gisErr !== null && 'gisType' in gisErr
        ? String((gisErr as { gisType?: unknown }).gisType || '')
        : '';
    const gisCode =
      typeof gisErr === 'object' && gisErr !== null && 'gisCode' in gisErr
        ? String((gisErr as { gisCode?: unknown }).gisCode || '')
        : '';
    const rawMsg = gisErr instanceof Error ? gisErr.message : String(gisErr || '');
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'this domain';

    if (gisType === 'popup_closed' || gisCode === 'access_denied') {
      throw new Error(
        'Brand / managed channel selector was closed or cancelled before granting access.'
      );
    }
    if (gisType === 'popup_failed_to_open') {
      throw new Error(
        'Popup was blocked by your browser or embedded preview. Open TubeWave Studio in a new tab or allow popups for this site and try again.'
      );
    }
    if (
      /origin|redirect|idpiframe|unauthorized|invalid_client|400/i.test(
        `${gisType} ${gisCode} ${rawMsg}`
      )
    ) {
      throw new Error(
        `Google Brand Account selector requires "${origin}" to be listed under Authorized JavaScript origins on OAuth Client 959233333082-06d6d5uq2qe3n8hq24uu1t3bus6f5raa in Google Cloud Console (project inspiring-rite-479609-r8).`
      );
    }
    throw new Error(
      rawMsg ||
        `Unable to open Google Brand Account selector on ${origin}. Ensure popups are allowed and "${origin}" is authorized in Google Cloud Console.`
    );
  }
};

/**
 * Authorizes a separate Google email account without signing the user out of
 * their active TubeWave Studio session.
 */
export const connectDifferentGoogleAccount = async (): Promise<{
  accessToken: string;
}> => {
  try {
    const token = await requestGisYouTubeToken({ prompt: 'select_account' });
    registerToken(token);
    if (!cachedAccessToken) cachedAccessToken = token;
    return { accessToken: token };
  } catch (gisErr) {
    const gisType =
      typeof gisErr === 'object' && gisErr !== null && 'gisType' in gisErr
        ? String((gisErr as { gisType?: unknown }).gisType || '')
        : '';
    const gisCode =
      typeof gisErr === 'object' && gisErr !== null && 'gisCode' in gisErr
        ? String((gisErr as { gisCode?: unknown }).gisCode || '')
        : '';
    if (gisType === 'popup_closed' || gisCode === 'access_denied') {
      throw new Error('Google account authorization was cancelled.');
    }
    try {
      const token = await requestSecondaryFirebaseYouTubeToken();
      registerToken(token);
      if (!cachedAccessToken) cachedAccessToken = token;
      return { accessToken: token };
    } catch (fbErr) {
      throw formatGoogleAuthError(fbErr);
    }
  }
};

export const trySilentYouTubeAuth = async (
  _email?: string | null
): Promise<string | null> => {
  // GIS initTokenClient({ prompt: 'none' }) still opens display=popup,
  // which browsers and embedded iframes block outside a direct user click.
  // Only return an already-granted in-memory token here; interactive flows
  // trigger an explicit user-initiated popup instead.
  return cachedAccessToken;
};

export const COMMENT_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';

let cachedCommentToken: string | null = null;

export const getCommentAccessToken = (): string | null => {
  return cachedCommentToken;
};

/**
 * Requests the YouTube comment permission (youtube.force-ssl) incrementally
 * only when a user posts a comment and their base token lacks that scope.
 * Keeps primary sign-in scopes untouched so existing verified OAuth stays clean.
 */
export const requestYouTubeCommentToken = async (
  loginHint?: string | null
): Promise<string> => {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('OAuth Client ID is missing in Firebase configuration.');
  }
  await loadGoogleIdentityServices();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google OAuth token client unavailable.');
  }

  const hintEmail = loginHint?.trim() || auth.currentUser?.email?.trim() || undefined;

  const token = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: `${SCOPES.join(' ')} ${COMMENT_SCOPE}`,
      prompt: 'consent',
      ...(hintEmail ? { login_hint: hintEmail } : {}),
      include_granted_scopes: true,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          finish(() =>
            reject(
              new Error(
                resp.error_description ||
                  'Comment permission was not granted. You can still copy the comment and paste it in YouTube Studio.'
              )
            )
          );
          return;
        }
        finish(() => resolve(resp.access_token as string));
      },
      error_callback: (err) => {
        finish(() =>
          reject(
            new Error(
              err?.message ||
                'Permission popup was closed before granting comment access.'
            )
          )
        );
      },
    });

    client.requestAccessToken({
      prompt: 'consent',
      ...(hintEmail ? { hint: hintEmail } : {}),
    });
  });

  cachedCommentToken = token;
  registerToken(token);
  return token;
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  cachedCommentToken = null;
  sessionTokens.clear();
  channelTokenMap.clear();
};

