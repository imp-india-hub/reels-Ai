import { auth } from './firebase';

let appSessionToken: string | null = null;
let claimedHashToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAppSessionToken(token: string | null): void {
  appSessionToken = token;
}

export function getAppSessionToken(): string | null {
  return appSessionToken;
}

export function setClaimedHashToken(token: string | null): void {
  claimedHashToken = token;
}

export function getClaimedHashToken(): string | null {
  return claimedHashToken;
}

export function setAppUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function isPublicContactPost(urlStr: string, method?: string): boolean {
  return urlStr === '/api/contact' && (method || 'GET').toUpperCase() === 'POST';
}

async function buildApiHeaders(
  urlStr: string,
  init: RequestInit | undefined,
  forceTokenRefresh: boolean
): Promise<Headers> {
  const headers = new Headers(init?.headers || {});
  if (urlStr.startsWith('/api/')) {
    if (appSessionToken) {
      headers.set('X-App-Session', appSessionToken);
    }
    if (claimedHashToken) {
      headers.set('X-Claimed-Hash', claimedHashToken);
    }
    if (!isPublicContactPost(urlStr, init?.method) && !headers.has('Authorization')) {
      const currentUser = auth.currentUser;
      if (currentUser) {
        try {
          const idToken = await currentUser.getIdToken(forceTokenRefresh);
          if (idToken) {
            headers.set('Authorization', `Bearer ${idToken}`);
          }
        } catch {
          // Proceed without bearer header; backend will return 401 cleanly
        }
      }
    }
  }
  return headers;
}

export async function safeFetchJson<T = unknown>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T> {
  const urlStr = typeof input === 'string' ? input : input.toString();
  const isProtectedApi =
    urlStr.startsWith('/api/') && !isPublicContactPost(urlStr, init?.method);

  let headers = await buildApiHeaders(urlStr, init, false);
  let res = await fetch(input, { ...init, headers });

  // Retry once with a force-refreshed Firebase ID token if a creator token just expired
  if (
    res.status === 401 &&
    isProtectedApi &&
    auth.currentUser &&
    !urlStr.startsWith('/api/app-auth/login')
  ) {
    const cloneText = await res.clone().text().catch(() => '');
    const lowerClone = cloneText.toLowerCase();
    const isAdminPassError =
      lowerClone.includes('admin password') || lowerClone.includes('app password');
    if (!isAdminPassError) {
      headers = await buildApiHeaders(urlStr, init, true);
      res = await fetch(input, { ...init, headers });
    }
  }

  const rawText = await res.text();

  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (urlStr.includes('/api/youtube/import-channel') && res.status === 403) {
        throw new Error(
          'This channel is not owned by the Google account you signed in with. Please sign in with the channel owner account.'
        );
      }
      if (res.status === 504) {
        throw new Error(
          'The server timed out before completing this request (HTTP 504). Please try again in a moment.'
        );
      }
      const titleMatch = rawText.match(/<title>([^<]+)<\/title>/i);
      const htmlHint = titleMatch?.[1]?.trim();
      const statusLabel = res.status ? `HTTP ${res.status}` : 'Network error';
      throw new Error(
        htmlHint
          ? `${statusLabel}: ${htmlHint}`
          : `${statusLabel}: Server returned an unexpected non-JSON response.`
      );
    }
  }

  if (!res.ok) {
    const errObj = parsed as { error?: string; message?: string } | null;
    const errMsg =
      errObj?.error ||
      errObj?.message ||
      `Request failed with status ${res.status}.`;
    const lowerErr = errMsg.toLowerCase();
    if (
      res.status === 401 &&
      !urlStr.startsWith('/api/app-auth/') &&
      (lowerErr.includes('admin password') || lowerErr.includes('app password'))
    ) {
      appSessionToken = null;
      unauthorizedHandler?.();
    }
    const apiError = new Error(errMsg) as Error & {
      status?: number;
      data?: Record<string, unknown> | null;
    };
    apiError.status = res.status;
    apiError.data = (parsed as Record<string, unknown> | null) || null;
    throw apiError;
  }

  return (parsed ?? {}) as T;
}

export async function uploadYouTubeThumbnailDirect(
  accessToken: string,
  videoId: string,
  imageBlob: Blob
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
      videoId
    )}&uploadType=media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': imageBlob.type || 'image/jpeg',
      },
      body: imageBlob,
    }
  );

  const rawText = await res.text();
  let parsed: {
    error?: { message?: string; errors?: Array<{ reason?: string; message?: string }> };
    message?: string;
  } | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      // Non-JSON response
    }
  }

  if (!res.ok) {
    const apiMsg =
      parsed?.error?.message ||
      parsed?.message ||
      `YouTube API returned HTTP ${res.status}`;
    const reason = parsed?.error?.errors?.[0]?.reason;
    if (res.status === 403) {
      throw new Error(
        `YouTube API 403 (${reason || apiMsg}): Custom thumbnails require Intermediate Features (phone verification) on your channel in YouTube Studio → Settings → Channel → Feature eligibility.`
      );
    }
    const err = new Error(apiMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
}

export async function uploadThumbnailWithFormatFallback(
  accessToken: string,
  videoId: string,
  format: 'short' | 'long_form',
  renderBlob: (targetFormat: 'short' | 'long_form') => Promise<Blob>
): Promise<'9:16' | '16:9'> {
  if (format === 'short') {
    const shortBlob = await renderBlob('short');
    try {
      await uploadYouTubeThumbnailDirect(accessToken, videoId, shortBlob);
      return '9:16';
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 400) {
        const wideBlob = await renderBlob('long_form');
        await uploadYouTubeThumbnailDirect(accessToken, videoId, wideBlob);
        return '16:9';
      }
      throw err;
    }
  }

  const wideBlob = await renderBlob('long_form');
  await uploadYouTubeThumbnailDirect(accessToken, videoId, wideBlob);
  return '16:9';
}
