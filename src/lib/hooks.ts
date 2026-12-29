import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

export function useTitle(title: string | undefined) {
  useEffect(() => { document.title = title ? `${title} | Tessel` : 'Tessel'; }, [title]);
}

const positions = new Map<string, number>();

/** New pages open at the top; going back returns to where the person was. */
export function useScrollMemory() {
  const { key, pathname } = useLocation();
  const action = useNavigationType();
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    let frame = 0;
    if (action === 'POP') {
      const y = positions.get(key) ?? 0;
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => window.scrollTo(0, y)); });
    } else if (action === 'PUSH') {
      window.scrollTo(0, 0);
    }
    const remember = () => positions.set(key, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', remember); };
  }, [key, pathname, action]);
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return online;
}

interface InstallEvent extends Event { prompt: () => Promise<{ outcome: string }> }
let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
const announce = () => listeners.forEach((listener) => listener());

// Registered at import time: browsers fire this once, often before the first render.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installEvent = event as InstallEvent;
  announce();
});
window.addEventListener('appinstalled', () => { installEvent = null; announce(); });

export function useInstall() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  const standalone = matchMedia('(display-mode: standalone)').matches
    || (navigator as { standalone?: boolean }).standalone === true;
  const appleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return {
    canPrompt: installEvent !== null,
    needsAppleSteps: appleTouch && !standalone,
    install: async () => {
      const event = installEvent;
      installEvent = null;
      await event?.prompt();
      announce();
    },
  };
}

export function timeAgo(iso: string) {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [604800, 'week'], [2629800, 'month'], [31557600, 'year']];
  if (seconds < 60) return 'just now';
  const [size, unit] = steps.findLast(([size]) => seconds >= size)!;
  return format.format(-Math.floor(seconds / size), unit);
}

/** Accepts "example.com" as well as full addresses; returns null for blank, undefined for unusable input. */
export function normaliseUrl(input: string): string | null | undefined {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : undefined;
  } catch {
    return undefined;
  }
}
