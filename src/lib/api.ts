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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read thumbnail image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to encode thumbnail image data.'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadYouTubeThumbnailDirect(
  accessToken: string,
  videoId: string,
  imageBlob: Blob
): Promise<{ thumbnailUrl?: string }> {
  const imageDataUrl = await blobToDataUrl(imageBlob);
  const res = await safeFetchJson<{ ok?: boolean; thumbnailUrl?: string }>(
    `/api/youtube/videos/${encodeURIComponent(videoId)}/thumbnail`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Token': accessToken,
      },
      body: JSON.stringify({ imageDataUrl }),
    }
  );
  return { thumbnailUrl: res.thumbnailUrl };
}

export async function waitForYouTubeVideoProcessing(
  accessToken: string,
  videoId: string,
  onProgress?: (status: string, attempt: number) => void
): Promise<void> {
  const maxAttempts = 36; // ~90s max wait (2.5s interval)
  const pollIntervalMs = 2500;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const statusRes = await safeFetchJson<{
        processingStatus?: string;
        processingFailureReason?: string | null;
        uploadStatus?: string;
        failureReason?: string | null;
      }>(
        `/api/youtube/videos/${encodeURIComponent(videoId)}/processing-status`,
        {
          headers: { 'X-YouTube-Token': accessToken },
        }
      );

      const procStatus = (statusRes.processingStatus || 'processing').toLowerCase();
      const uploadStatus = (statusRes.uploadStatus || '').toLowerCase();
      onProgress?.(procStatus, attempt);

      if (
        procStatus === 'failed' ||
        procStatus === 'terminated' ||
        uploadStatus === 'failed' ||
        uploadStatus === 'rejected'
      ) {
        throw new Error(
          statusRes.failureReason ||
            statusRes.processingFailureReason ||
            `YouTube video processing ${procStatus || uploadStatus}.`
        );
      }

      if (procStatus === 'succeeded') {
        // Brief settle buffer so Shorts transcoding commits before thumbnails.set
        await new Promise((r) => setTimeout(r, 1500));
        return;
      }
    } catch (err) {
      if (
        err instanceof Error &&
        /processing (failed|terminated)|rejected/i.test(err.message)
      ) {
        throw err;
      }
      // Transient polling error: keep waiting until maxAttempts
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
  }
}

export async function uploadThumbnailWithFormatFallback(
  accessToken: string,
  videoId: string,
  format: 'short' | 'long_form',
  renderBlob: (targetFormat: 'short' | 'long_form') => Promise<Blob>
): Promise<{ ratio: '9:16' | '16:9'; thumbnailUrl?: string }> {
  if (format === 'short') {
    const shortBlob = await renderBlob('short');
    try {
      const res = await uploadYouTubeThumbnailDirect(accessToken, videoId, shortBlob);
      return { ratio: '9:16', thumbnailUrl: res.thumbnailUrl };
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (
        status === 400 ||
        status === 413 ||
        status === 415 ||
        status === 422 ||
        status === 500
      ) {
        const wideBlob = await renderBlob('long_form');
        const res = await uploadYouTubeThumbnailDirect(accessToken, videoId, wideBlob);
        return { ratio: '16:9', thumbnailUrl: res.thumbnailUrl };
      }
      throw err;
    }
  }

  const wideBlob = await renderBlob('long_form');
  const res = await uploadYouTubeThumbnailDirect(accessToken, videoId, wideBlob);
  return { ratio: '16:9', thumbnailUrl: res.thumbnailUrl };
}
