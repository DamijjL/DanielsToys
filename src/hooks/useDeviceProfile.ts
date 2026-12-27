import { useEffect, useState } from 'react';

export type DeviceCategory = 'mobile' | 'tablet' | 'laptop' | 'desktop';
export type DeviceOrientation = 'portrait' | 'landscape';
export type DeviceInput = 'touch' | 'mouse';

export interface DeviceProfile {
  category: DeviceCategory;
  orientation: DeviceOrientation;
  input: DeviceInput;
  width: number;
  height: number;
  isTouch: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktopOrLaptop: boolean;
}

const DEFAULT_PROFILE: DeviceProfile = {
  category: 'desktop',
  orientation: 'landscape',
  input: 'mouse',
  width: 1440,
  height: 900,
  isTouch: false,
  isMobile: false,
  isTablet: false,
  isDesktopOrLaptop: true,
};

function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;

  const width = window.innerWidth || document.documentElement.clientWidth || 1280;
  const height = window.innerHeight || document.documentElement.clientHeight || 720;
  const orientation: DeviceOrientation = width >= height ? 'landscape' : 'portrait';

  const coarseMedia =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  const isTouch = coarseMedia || hasTouchPoints;
  const input: DeviceInput = isTouch ? 'touch' : 'mouse';

  let category: DeviceCategory;
  // Phone in portrait or compact landscape touch screen
  if (width < 640 || (isTouch && height < 500 && width < 960)) {
    category = 'mobile';
  } else if (width < 1024 || (isTouch && width < 1280)) {
    // Portrait/landscape tablets (including iPad 1024px)
    category = 'tablet';
  } else if (width < 1440) {
    category = 'laptop';
  } else {
    category = 'desktop';
  }

  return {
    category,
    orientation,
    input,
    width,
    height,
    isTouch,
    isMobile: category === 'mobile',
    isTablet: category === 'tablet',
    isDesktopOrLaptop: category === 'laptop' || category === 'desktop',
  };
}

function applyDeviceProfileToDocument(profile: DeviceProfile): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-device', profile.category);
  root.setAttribute('data-orientation', profile.orientation);
  root.setAttribute('data-input', profile.input);

  // Subtle responsive CSS variables consumed by index.css for smooth cross-device scaling
  const scaleMap: Record<DeviceCategory, string> = {
    mobile: '1',
    tablet: '1.02',
    laptop: '1',
    desktop: '1.04',
  };
  const maxWidthMap: Record<DeviceCategory, string> = {
    mobile: '100%',
    tablet: '1024px',
    laptop: '1280px',
    desktop: '1440px',
  };

  root.style.setProperty('--device-scale', scaleMap[profile.category]);
  root.style.setProperty('--app-max-width', maxWidthMap[profile.category]);
  root.style.setProperty('--app-vw', `${profile.width}px`);
  root.style.setProperty('--app-vh', `${profile.height}px`);
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => {
    const initial = detectDeviceProfile();
    applyDeviceProfileToDocument(initial);
    return initial;
  });

  useEffect(() => {
    let rafId = 0;
    const sync = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = detectDeviceProfile();
        applyDeviceProfileToDocument(next);
        setProfile((prev) =>
          prev.category === next.category &&
          prev.orientation === next.orientation &&
          prev.input === next.input &&
          Math.abs(prev.width - next.width) < 12 &&
          Math.abs(prev.height - next.height) < 12
            ? prev
            : next,
        );
      });
    };

    sync();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });

    const pointerMq =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    pointerMq?.addEventListener?.('change', sync);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      pointerMq?.removeEventListener?.('change', sync);
    };
  }, []);

  return profile;
}
