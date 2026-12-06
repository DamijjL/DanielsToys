const IMGBB_VIEWER_RE = /^https?:\/\/(?:www\.)?ibb\.co\/([a-zA-Z0-9]{4,16})\/?$/;
const GDRIVE_FILE_RE = /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,80})\b/;
const GDRIVE_OPEN_RE = /^https?:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,80})\b/;

const resolvedCache = new Map<string, string | null>();
const inflightCache = new Map<string, Promise<string | null>>();

export function extractImgBbCode(url: string): string | null {
  const trimmed = (url || '').trim();
  const match = IMGBB_VIEWER_RE.exec(trimmed);
  return match ? match[1] : null;
}

export function isImgBbViewerUrl(url: string): boolean {
  return extractImgBbCode(url) !== null;
}

export function normalizeKnownImageUrl(url: string): string {
  const trimmed = (url || '').trim();
  const gdFile = GDRIVE_FILE_RE.exec(trimmed);
  if (gdFile) {
    return `https://lh3.googleusercontent.com/d/${gdFile[1]}`;
  }
  const gdOpen = GDRIVE_OPEN_RE.exec(trimmed);
  if (gdOpen) {
    return `https://lh3.googleusercontent.com/d/${gdOpen[1]}`;
  }
  return trimmed;
}

export async function resolveImgBbDirectUrl(url: string): Promise<string | null> {
  const code = extractImgBbCode(url);
  if (!code) return null;

  if (resolvedCache.has(code)) {
    return resolvedCache.get(code) ?? null;
  }
  const existing = inflightCache.get(code);
  if (existing) return existing;

  const task = (async () => {
    try {
      const resp = await fetch(`/api/resolve-ibb?code=${encodeURIComponent(code)}`);
      if (!resp.ok) {
        resolvedCache.set(code, null);
        return null;
      }
      const data = (await resp.json()) as { directUrl?: unknown };
      const directUrl =
        typeof data.directUrl === 'string' && data.directUrl.startsWith('https://i.ibb.co/')
          ? data.directUrl.slice(0, 500)
          : null;
      resolvedCache.set(code, directUrl);
      return directUrl;
    } catch {
      resolvedCache.set(code, null);
      return null;
    } finally {
      inflightCache.delete(code);
    }
  })();

  inflightCache.set(code, task);
  return task;
}

export async function resolveImgBbBatch<T extends { imageUrl: string }>(
  items: T[],
  onProgress?: (done: number, total: number) => void,
  concurrency = 5,
): Promise<Map<T, string>> {
  const targets = items.filter((it) => isImgBbViewerUrl(it.imageUrl));
  const results = new Map<T, string>();
  if (targets.length === 0) return results;

  let cursor = 0;
  let completed = 0;

  const worker = async () => {
    while (cursor < targets.length) {
      const idx = cursor++;
      const item = targets[idx];
      const resolved = await resolveImgBbDirectUrl(item.imageUrl);
      if (resolved) {
        results.set(item, resolved);
      }
      completed++;
      onProgress?.(completed, targets.length);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, targets.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
