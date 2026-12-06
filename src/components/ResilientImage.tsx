import { useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';
import {
  extractFirebaseImageId,
  fetchProductImageDataUrl,
} from '../lib/firestoreService';
import {
  isImgBbViewerUrl,
  normalizeKnownImageUrl,
  resolveImgBbDirectUrl,
} from '../lib/imageResolver';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}

const MAX_AUTO_RETRIES = 3;
const RETRY_DELAYS_MS = [1800, 4500, 9000];
const REMOTE_TIMEOUT_MS = 14000;

function withRetryParam(url: string, attempt: number): string {
  if (attempt <= 0 || !/^https?:\/\//i.test(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}retry=${attempt}`;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
}: ResilientImageProps) {
  const normalized = normalizeKnownImageUrl(src);
  const fbImageId = extractFirebaseImageId(normalized);
  const needsIbbResolve = isImgBbViewerUrl(normalized);
  const needsAsyncResolve = Boolean(fbImageId) || needsIbbResolve;
  const isRemote = /^https?:\/\//i.test(normalized);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string>(needsAsyncResolve ? '' : normalized);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(loading === 'eager');

  // Reset & resolve ibb.co viewer links whenever src changes
  useEffect(() => {
    let active = true;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setFailed(false);
    setLoaded(false);
    setAttempt(0);

    if (!normalized) {
      setResolvedSrc('');
      return;
    }

    if (fbImageId) {
      setResolvedSrc('');
      void fetchProductImageDataUrl(fbImageId).then((dataUrl) => {
        if (!active) return;
        if (dataUrl) {
          setResolvedSrc(dataUrl);
        } else {
          setFailed(true);
        }
      });
      return () => {
        active = false;
      };
    }

    if (!isImgBbViewerUrl(normalized)) {
      setResolvedSrc(normalized);
      return;
    }

    setResolvedSrc('');
    void resolveImgBbDirectUrl(normalized).then((direct) => {
      if (!active) return;
      if (direct) {
        setResolvedSrc(direct);
      } else {
        setFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [normalized, fbImageId]);

  // Track visibility so lazy images below the fold don't hit timeout prematurely
  useEffect(() => {
    if (loading === 'eager' || inView) return;
    const node = imgRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, inView, resolvedSrc]);

  // Handle already-cached images synchronously after render
  useEffect(() => {
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [resolvedSrc, attempt]);

  // Recover automatically if a free CDN (e.g. i.ibb.co) hangs with a slow 503
  useEffect(() => {
    if (!isRemote || !resolvedSrc || !inView || loaded || failed) return;
    const timer = window.setTimeout(() => {
      if (attempt < MAX_AUTO_RETRIES) {
        setAttempt((prev) => prev + 1);
      } else {
        setFailed(true);
      }
    }, REMOTE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [isRemote, resolvedSrc, inView, loaded, failed, attempt]);

  const scheduleRetryOrFail = () => {
    if (isRemote && attempt < MAX_AUTO_RETRIES) {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      const delay = RETRY_DELAYS_MS[attempt] ?? 6000;
      const jitter = Math.floor(Math.random() * 600);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setAttempt((prev) => prev + 1);
      }, delay + jitter);
    } else {
      setFailed(true);
    }
  };

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  if (!normalized || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-white text-[#143d7a] p-4 text-center ${className}`}
      >
        <Package className="w-8 h-8 mb-2 opacity-65 shrink-0" strokeWidth={1.5} />
        <span className="text-xs font-medium leading-snug max-w-[16ch] opacity-85 line-clamp-2">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  if (!resolvedSrc) {
    return (
      <div
        aria-hidden="true"
        className={`bg-white animate-pulse ${className}`}
      />
    );
  }

  const effectiveSrc = withRetryParam(resolvedSrc, attempt);

  return (
    <img
      ref={imgRef}
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={scheduleRetryOrFail}
      className={`${className} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}
